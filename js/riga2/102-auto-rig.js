// 102-auto-rig.js — RIGA 2.4 (cua so "Auto Rig / Tu dong Rig", vuot ngoai 2.060 muc)
// Lam gi: 3 muc lon, 47 muc nho, moi muc la 1 ham logic thuan (khong DOM,
//   khong three, khong fetch) de integrator noi nut/tab sau:
//   A. Auto Character Detection (20 muc): nhan dien khop/bo phan tren mesh
//      dang chon, tra {found, position, confidence} + {status,value,unit,details}.
//   B. Auto Skeleton Generate (15 muc): tao xuong that tren rig (dung lai
//      module 27/08, chi doc), tra so xuong tao ra + vi tri dat.
//   C. Auto Rig Configuration (12 muc): cau hinh that tren rig da tao
//      (roll/deform/IK/FK/pole/shapes/colors/layers/constraints/drivers/
//      validation), tra trang thai truoc/sau + so do.
//   + runFullAutoRig(): Detection -> Skeleton -> Configuration, 1 bam.
// Phuong phap do (KHONG phai "AI") — ghi ro de integrator/UI khong ghi sai:
//   - Detection: do bounding box tong + bounding box tung part (module 07
//     measureLandmarks) + ti le profile human. Mot khop chi tinh la "tim
//     thay" (found) khi landmark cua no co source 'measured:*' (do that tu
//     part box); source 'inferred:*' (suy tu ti le, part thieu) = KHONG tim
//     thay, van tra vi tri uoc luong + confidence thap; 'derived' (vd ngon
//     chan suy tu ban chan do that) = tim thay, confidence cap 0.70.
//     Ngon tay: bbox khong phan giai duoc -> 'skipped' (can do vertex,
//     module 72), khong bao tim thay gia.
//   - Skeleton: vi tri xuong = landmark do that; khop nao chi uoc luong thi
//     van tao xuong o vi tri uoc luong + ghi warning trong details.
//   - Configuration: ap dung truc tiep len du lieu rig thuan (27/27b/30/31/
//     46/87/90-91), truoc/sau dem that.
// Gioi han:
//   - Mesh dau vao: {min,max,parts?} (dang 07) hoac {bounds:{...}} hoac
//     {positions:[x,y,z,...]} (chi tinh bbox tong, khong tach part —
//     part nao khong co box rieng thi bi bao "khong tim thay", dung).
//   - He toa do: Y len, mat dat y = min.y, mat truoc +Z, _L o -X, _R o +X
//     (quy uoc module 07/27). Don vi met, do, mm khi ghi ro.
//   - Khong tu scale chieu cao, khong tu rescale mesh; khong skin/weight
//     (skin thuoc module 96-97); khong xuat file (xuat thuoc 21/39/61).

import { measureLandmarks, boundsFromVertices } from './07-measure-landmarks.js';
import { createBone, normalizeSkeleton, validateSkeleton, setBoneOrientation } from './27-bone-factory.js';
import { autoBoneRoll } from './27b-autorig-config.js';
import { createConstraint } from './30-constraints.js';
import { createDriver, evaluateExpression } from './31-drivers.js';
import { jointLimitsFor } from './46-ik-constraints.js';
import { assignShapesForRoles, ROLE_SHAPE_COLORS } from './87-bone-shapes.js';
import { runAllErrorChecks } from './91-error-fixes.js';

// --- Hang so cua so ---------------------------------------------------------
export const SYMMETRY_TOLERANCE_MM = 25; // sai so doi xung toi da cho phep (mm)
export const JOINT_POSITION_MIN = 18; // so khop toi thieu de "Joint Positions" pass (tren 23)
export const FULL_SKELETON_BONE_COUNT = 65; // tong xuong generateFullSkeleton tao (mac dinh, du weapon + hair)
export const SIDE_COLORS = Object.freeze({ L: '#2196f3', R: '#e63946', C: '#06d6a0' });
export const LAYER_BY_ROLE = Object.freeze({
  deform: 0, bone: 0, control: 1, mechanism: 2, helper: 3, root: 4, master: 4, end: 3,
});

// Cau truc cua so de integrator noi UI (chi du lieu, khong DOM).
export const AUTO_RIG_WINDOW = Object.freeze({
  id: 'autoRig',
  title: 'Auto Rig / Tu dong Rig',
  sections: Object.freeze([
    {
      id: 'detection', title: 'Auto Character Detection',
      method: 'Do bounding box + part box (module 07) + ti le profile; found = landmark co source measured',
      items: Object.freeze(['characterMesh', 'bodyParts', 'head', 'neck', 'shoulder', 'elbow', 'wrist', 'hand', 'fingers', 'pelvis', 'hip', 'knee', 'ankle', 'foot', 'toe', 'leftSide', 'rightSide', 'symmetry', 'jointPositions', 'orientation']),
    },
    {
      id: 'skeleton', title: 'Auto Skeleton Generate',
      method: 'Dat xuong tu landmark do that (module 27/08); khop uoc luong van tao + warning',
      items: Object.freeze(['root', 'hips', 'spine', 'chest', 'neck', 'head', 'arms', 'fingers', 'legs', 'feet', 'twistBones', 'facialBones', 'auxiliaryBones', 'weaponBones', 'hairBones']),
    },
    {
      id: 'config', title: 'Auto Rig Configuration',
      method: 'Ap dung truc tiep len du lieu rig thuan (27/27b/30/31/46/87/90-91)',
      items: Object.freeze(['boneRoll', 'deformSetup', 'ikSetup', 'fkSetup', 'ikfkSwitching', 'poleVector', 'controllerShapes', 'controllerColors', 'controllerLayers', 'constraints', 'driverSetup', 'rigValidation']),
    },
  ]),
});

// --- Tien ich thuan ---------------------------------------------------------
function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function isVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
}
function clamp01(x) { return Math.min(1, Math.max(0, x)); }
function vAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function vSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vScale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function vLen(a) { return Math.hypot(a[0], a[1], a[2]); }
function vNorm(a) {
  const l = vLen(a);
  return l < 1e-12 ? null : [a[0] / l, a[1] / l, a[2] / l];
}
function vDist(a, b) { return vLen(vSub(a, b)); }
function vMid(a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; }
function round3(n) { return Math.round(n * 1000) / 1000; }

/** Ket qua chuan moi muc nho: {status, value, unit, details} + truong rieng. */
function item(status, value, unit, details = {}, extra = {}) {
  return { status, value, unit, details, ...extra };
}

// --- Chuan hoa mesh dau vao -------------------------------------------------
/**
 * normalizeAutoRigMesh(mesh) => {bounds, vertexCount, source}
 * Chap nhan: {min,max,parts?} | {bounds:{min,max,parts?}} |
 * {positions:[x,y,z,...], parts?}. Nem loi neu khong co bbox/vertex hop le.
 */
export function normalizeAutoRigMesh(mesh) {
  if (!mesh || typeof mesh !== 'object' || Array.isArray(mesh)) {
    throw new Error('normalizeAutoRigMesh: mesh phai la object {min,max,parts?} hoac {positions:[...]}');
  }
  if (Array.isArray(mesh.positions)) {
    const b = boundsFromVertices(mesh.positions); // nem loi neu vertex sai
    const parts = mesh.parts && typeof mesh.parts === 'object' ? mesh.parts : {};
    return { bounds: { min: b.min, max: b.max, parts }, vertexCount: b.vertexCount, source: 'vertices' };
  }
  const raw = mesh.bounds && typeof mesh.bounds === 'object' ? mesh.bounds : mesh;
  if (!isVec3(raw.min) || !isVec3(raw.max)) {
    throw new Error('normalizeAutoRigMesh: mesh can min/max [x,y,z] hop le hoac positions');
  }
  if (raw.max[1] <= raw.min[1]) throw new Error('normalizeAutoRigMesh: chieu cao bounding box phai > 0');
  const parts = raw.parts && typeof raw.parts === 'object' ? raw.parts : {};
  return { bounds: { min: [...raw.min], max: [...raw.max], parts }, vertexCount: null, source: 'bounds' };
}

/** Do landmark 1 lan tu mesh (module 07). */
function measure(mesh) {
  const { bounds } = normalizeAutoRigMesh(mesh);
  return measureLandmarks(bounds);
}

// --- Doc landmark -----------------------------------------------------------
function lmEntry(measured, name) {
  const dict = measured && measured.landmarks ? measured.landmarks : measured;
  if (!dict || typeof dict !== 'object') return null;
  const e = dict[name];
  if (!e) return null;
  return Array.isArray(e) ? { pos: [...e], confidence: 1, source: 'measured:array' } : e;
}
function lmPos(measured, name) {
  const e = lmEntry(measured, name);
  return e ? [...e.pos] : null;
}
function isMeasured(e) {
  return !!e && typeof e.source === 'string' && e.source.startsWith('measured');
}
function isInferred(e) {
  return !!e && typeof e.source === 'string' && e.source.startsWith('inferred');
}
function sourceNote(e) {
  if (!e) return 'khong co landmark';
  if (isMeasured(e)) return `do that (${e.source})`;
  if (isInferred(e)) return `uoc luong tu ti le (${e.source}) — part khong co box do that`;
  return e.source || 'khong ro nguon';
}

// ===========================================================================
// A. AUTO CHARACTER DETECTION (20 muc)
// Moi ham: detectX(mesh, pre?) — pre = ket qua measureLandmarks() co san
// (detectAllCharacter truyen vao de khoi do lai 20 lan). Tra item chuan +
// {found, position, confidence}.
// ===========================================================================

function det(status, found, position, confidence, value, unit, details) {
  return item(status, value, unit, details, { found: !!found, position: position ?? null, confidence: clamp01(confidence ?? 0) });
}

/** Cap L/R: tim thay khi CA HAI ben deu measured. */
function pairDetect(measured, leftName, rightName, label) {
  const l = lmEntry(measured, leftName);
  const r = lmEntry(measured, rightName);
  const found = isMeasured(l) && isMeasured(r);
  const pos = l && r ? vMid(l.pos, r.pos) : (l ? [...l.pos] : r ? [...r.pos] : null);
  const conf = found ? Math.min(l.confidence, r.confidence) : Math.max(l ? l.confidence : 0, r ? r.confidence : 0);
  const distMm = l && r ? round3(vDist(l.pos, r.pos) * 1000) : null;
  return det(found ? 'pass' : 'fail', found, pos, conf, distMm, 'mm', {
    label,
    left: { name: leftName, found: isMeasured(l), confidence: l ? l.confidence : 0, note: sourceNote(l) },
    right: { name: rightName, found: isMeasured(r), confidence: r ? r.confidence : 0, note: sourceNote(r) },
    distanceMm: distMm,
  });
}

/** 1. Detect Character Mesh — co mesh hop le khong, cao bao nhieu. */
export function detectCharacterMesh(mesh, pre = null) {
  let m;
  try { m = pre ?? measure(mesh); } catch (e) {
    return det('fail', false, null, 0, 0, 'm', { label: 'Character Mesh', error: e.message });
  }
  const h = m.heightM;
  const sane = h >= 0.3 && h <= 3.0;
  const center = [m.centerX, m.groundY + h / 2, m.centerZ];
  return det('pass', true, center, sane ? 0.95 : 0.6, round3(h), 'm', {
    label: 'Character Mesh',
    heightM: round3(h),
    center,
    groundY: round3(m.groundY),
    saneHeightRange: sane ? '0.3–3.0 m: binh thuong' : 'ngoai 0.3–3.0 m: kiem tra lai ti le mesh',
    warnings: m.warnings ?? [],
  });
}

/** 2. Detect Body Parts — dem part co box do that (head/torso/arm_L/arm_R/leg_L/leg_R). */
export function detectBodyParts(mesh, pre = null) {
  const m = pre ?? measure(mesh);
  const partNames = ['head', 'torso', 'arm_L', 'arm_R', 'leg_L', 'leg_R'];
  // Part nao co box hop le thi tinh la do that.
  let boundsParts = {};
  try { boundsParts = normalizeAutoRigMesh(mesh).bounds.parts || {}; } catch { boundsParts = {}; }
  const isBox = (b) => b && isVec3(b.min) && isVec3(b.max);
  const foundParts = partNames.filter((n) => isBox(boundsParts[n]));
  const missingParts = partNames.filter((n) => !isBox(boundsParts[n]));
  const allFound = missingParts.length === 0;
  const center = [m.centerX, m.groundY + m.heightM / 2, m.centerZ];
  return det(allFound ? 'pass' : 'fail', allFound, center, allFound ? 0.95 : 0.5 + 0.08 * foundParts.length,
    foundParts.length, 'parts', {
      label: 'Body Parts', foundParts, missingParts,
      note: missingParts.length ? `thieu part: ${missingParts.join(', ')} — khop thuoc part nay chi uoc luong tu ti le` : 'du 6 part',
    });
}

/** 3. Detect Head. */
export function detectHead(mesh, pre = null) {
  const m = pre ?? measure(mesh);
  const e = lmEntry(m, 'headCenter');
  const found = isMeasured(e);
  return det(found ? 'pass' : 'fail', found, e ? [...e.pos] : null, e ? e.confidence : 0,
    e ? round3(e.pos[1]) : null, 'm', { label: 'Head', note: sourceNote(e) });
}

/** 4. Detect Neck. */
export function detectNeck(mesh, pre = null) {
  const m = pre ?? measure(mesh);
  const e = lmEntry(m, 'neck');
  const found = isMeasured(e);
  return det(found ? 'pass' : 'fail', found, e ? [...e.pos] : null, e ? e.confidence : 0,
    e ? round3(e.pos[1]) : null, 'm', { label: 'Neck', note: sourceNote(e) });
}

/** 5. Detect Shoulder — ca 2 vai; value = be rong vai (mm). */
export function detectShoulder(mesh, pre = null) {
  const m = pre ?? measure(mesh);
  return pairDetect(m, 'shoulder_L', 'shoulder_R', 'Shoulder');
}

/** 6. Detect Elbow — ca 2 khuyu. */
export function detectElbow(mesh, pre = null) {
  const m = pre ?? measure(mesh);
  return pairDetect(m, 'elbow_L', 'elbow_R', 'Elbow');
}

/** 7. Detect Wrist — ca 2 co tay. */
export function detectWrist(mesh, pre = null) {
  const m = pre ?? measure(mesh);
  return pairDetect(m, 'wrist_L', 'wrist_R', 'Wrist');
}

/** 8. Detect Hand — ca 2 ban tay. */
export function detectHand(mesh, pre = null) {
  const m = pre ?? measure(mesh);
  return pairDetect(m, 'hand_L', 'hand_R', 'Hand');
}

/** 9. Detect Fingers — bbox KHONG phan giai duoc ngon tay: skipped neu khong
 *  co part fingers_L/fingers_R rieng; found chi khi mesh nap box ngon tay. */
export function detectFingers(mesh, pre = null) {
  const m = pre ?? measure(mesh);
  let parts = {};
  try { parts = normalizeAutoRigMesh(mesh).bounds.parts || {}; } catch { parts = {}; }
  const isBox = (b) => b && isVec3(b.min) && isVec3(b.max);
  const hasL = isBox(parts.fingers_L);
  const hasR = isBox(parts.fingers_R);
  const wrist = lmPos(m, 'wrist_L');
  if (hasL && hasR) {
    const cL = [(parts.fingers_L.min[0] + parts.fingers_L.max[0]) / 2,
      (parts.fingers_L.min[1] + parts.fingers_L.max[1]) / 2,
      (parts.fingers_L.min[2] + parts.fingers_L.max[2]) / 2];
    const cR = [(parts.fingers_R.min[0] + parts.fingers_R.max[0]) / 2,
      (parts.fingers_R.min[1] + parts.fingers_R.max[1]) / 2,
      (parts.fingers_R.min[2] + parts.fingers_R.max[2]) / 2];
    return det('pass', true, vMid(cL, cR), 0.9, 10, 'fingers', {
      label: 'Fingers', note: 'do that tu part fingers_L/fingers_R',
    });
  }
  return det('skipped', false, wrist, 0, 0, 'fingers', {
    label: 'Fingers',
    note: 'bbox khong phan giai duoc ngon tay — can do vertex that (module 72-mesh-rig); khong bao tim thay gia. Nap part fingers_L/fingers_R de do that.',
    hasFingersPart: { L: hasL, R: hasR },
  });
}

/** 10. Detect Pelvis — tam xuong chau. */
export function detectPelvis(mesh, pre = null) {
  const m = pre ?? measure(mesh);
  const e = lmEntry(m, 'hipsCenter');
  const found = isMeasured(e);
  return det(found ? 'pass' : 'fail', found, e ? [...e.pos] : null, e ? e.confidence : 0,
    e ? round3(e.pos[1]) : null, 'm', { label: 'Pelvis', note: sourceNote(e) });
}

/** 11. Detect Hip — ca 2 hong. */
export function detectHip(mesh, pre = null) {
  const m = pre ?? measure(mesh);
  return pairDetect(m, 'hip_L', 'hip_R', 'Hip');
}

/** 12. Detect Knee — ca 2 goi. */
export function detectKnee(mesh, pre = null) {
  const m = pre ?? measure(mesh);
  return pairDetect(m, 'knee_L', 'knee_R', 'Knee');
}

/** 13. Detect Ankle — ca 2 co chan. */
export function detectAnkle(mesh, pre = null) {
  const m = pre ?? measure(mesh);
  return pairDetect(m, 'ankle_L', 'ankle_R', 'Ankle');
}

/** 14. Detect Foot — ca 2 ban chan. */
export function detectFoot(mesh, pre = null) {
  const m = pre ?? measure(mesh);
  return pairDetect(m, 'foot_L', 'foot_R', 'Foot');
}

/** 15. Detect Toe — ngon chan: suy tu ban chan do that (derived, cap 0.70),
 *  khong phai do truc tiep; chan chua do thi khong tim thay. */
export function detectToe(mesh, pre = null) {
  const m = pre ?? measure(mesh);
  const footL = lmEntry(m, 'foot_L');
  const footR = lmEntry(m, 'foot_R');
  const toeL = lmEntry(m, 'toe_L');
  const toeR = lmEntry(m, 'toe_R');
  const feetMeasured = isMeasured(footL) && isMeasured(footR);
  const pos = toeL && toeR ? vMid(toeL.pos, toeR.pos) : null;
  if (feetMeasured) {
    return det('pass', true, pos, 0.7, toeL && toeR ? round3(vDist(toeL.pos, toeR.pos) * 1000) : null, 'mm', {
      label: 'Toe',
      note: 'derived: ngon chan = ban chan do that + huong ve truoc (khong do truc tiep dau ngon)',
    });
  }
  return det('fail', false, pos, toeL ? toeL.confidence : 0, null, 'mm', {
    label: 'Toe', note: 'ban chan chua do that — khong suy duoc ngon chan',
  });
}

/** 16. Detect Left Side — tat ca khop ben trai co do that khong. */
export function detectLeftSide(mesh, pre = null) {
  return detectSide(mesh, pre, 'L');
}

/** 17. Detect Right Side — tat ca khop ben phai co do that khong. */
export function detectRightSide(mesh, pre = null) {
  return detectSide(mesh, pre, 'R');
}

const SIDE_JOINTS = ['shoulder', 'elbow', 'wrist', 'hand', 'hip', 'knee', 'ankle', 'foot'];
function detectSide(mesh, pre, side) {
  const m = pre ?? measure(mesh);
  const rows = SIDE_JOINTS.map((j) => {
    const e = lmEntry(m, `${j}_${side}`);
    return { name: `${j}_${side}`, found: isMeasured(e), confidence: e ? e.confidence : 0, note: sourceNote(e) };
  });
  const foundCount = rows.filter((r) => r.found).length;
  const allFound = foundCount === rows.length;
  const missing = rows.filter((r) => !r.found).map((r) => r.name);
  const firstFound = rows.find((r) => r.found);
  const pos = firstFound ? lmPos(m, firstFound.name) : null;
  return det(allFound ? 'pass' : 'fail', allFound, pos,
    allFound ? 0.9 : 0.4 + 0.05 * foundCount, foundCount, 'joints', {
      label: side === 'L' ? 'Left Side' : 'Right Side', side,
      joints: rows, missing,
      note: allFound ? `du ${rows.length}/${rows.length} khop ben ${side}` : `thieu ben ${side}: ${missing.join(', ')}`,
    });
}

/** 18. Detect Symmetry — sai so doi xung: guong khop phai qua tam X, do lech
 *  voi khop trai (chi tinh tren cap khop CA HAI ben deu do that). */
export function detectSymmetry(mesh, pre = null) {
  const m = pre ?? measure(mesh);
  const pairs = ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'];
  const cx = m.centerX;
  const rows = [];
  for (const j of pairs) {
    const l = lmEntry(m, `${j}_L`);
    const r = lmEntry(m, `${j}_R`);
    if (!isMeasured(l) || !isMeasured(r)) {
      rows.push({ name: j, measured: false, errorMm: null, note: 'thieu 1 ben do that — khong do doi xung cap nay' });
      continue;
    }
    const mirroredR = [2 * cx - r.pos[0], r.pos[1], r.pos[2]];
    const errMm = round3(vDist(l.pos, mirroredR) * 1000);
    rows.push({ name: j, measured: true, errorMm: errMm });
  }
  const measuredRows = rows.filter((r) => r.measured);
  if (measuredRows.length === 0) {
    return det('skipped', false, [cx, m.groundY + m.heightM / 2, m.centerZ], 0, null, 'mm', {
      label: 'Symmetry', pairs: rows,
      note: 'khong co cap khop nao ca 2 ben deu do that — khong do duoc doi xung',
    });
  }
  const errors = measuredRows.map((r) => r.errorMm);
  const maxErr = Math.max(...errors);
  const meanErr = round3(errors.reduce((a, b) => a + b, 0) / errors.length);
  const pass = maxErr <= SYMMETRY_TOLERANCE_MM;
  return det(pass ? 'pass' : 'fail', pass, [cx, m.groundY + m.heightM / 2, m.centerZ],
    pass ? 0.95 : 0.5, maxErr, 'mm', {
      label: 'Symmetry', pairs: rows, maxErrorMm: maxErr, meanErrorMm: meanErr,
      toleranceMm: SYMMETRY_TOLERANCE_MM,
      note: pass ? `doi xung tot: lech lon nhat ${maxErr} mm (<= ${SYMMETRY_TOLERANCE_MM} mm)` : `lech doi xung ${maxErr} mm > ${SYMMETRY_TOLERANCE_MM} mm — kiem tra mesh lech trai/phai`,
    });
}

/** 19. Detect Joint Positions — liet ke vi tri tat ca khop tim duoc. */
export const JOINT_POSITION_NAMES = Object.freeze([
  'headCenter', 'neck', 'chest', 'spine', 'hipsCenter',
  'shoulder_L', 'shoulder_R', 'elbow_L', 'elbow_R', 'wrist_L', 'wrist_R',
  'hand_L', 'hand_R', 'hip_L', 'hip_R', 'knee_L', 'knee_R',
  'ankle_L', 'ankle_R', 'foot_L', 'foot_R', 'toe_L', 'toe_R',
]);
export function detectJointPositions(mesh, pre = null) {
  const m = pre ?? measure(mesh);
  const joints = JOINT_POSITION_NAMES.map((name) => {
    const e = lmEntry(m, name);
    let found = isMeasured(e);
    let note = sourceNote(e);
    // Ngon chan: derived tu ban chan do that (giong detectToe).
    if (name.startsWith('toe_')) {
      const foot = lmEntry(m, name.replace('toe_', 'foot_'));
      if (isMeasured(foot)) { found = true; note = 'derived: suy tu ban chan do that'; }
    }
    return {
      name, found, position: e ? [...e.pos] : null,
      confidence: found ? (name.startsWith('toe_') && !isMeasured(e) ? 0.7 : e.confidence) : (e ? e.confidence : 0),
      note,
    };
  });
  const foundCount = joints.filter((j) => j.found).length;
  const missing = joints.filter((j) => !j.found).map((j) => j.name);
  const pass = foundCount >= JOINT_POSITION_MIN;
  return det(pass ? 'pass' : 'fail', pass, null, pass ? 0.9 : 0.5, foundCount, 'joints', {
    label: 'Joint Positions', joints, missing,
    total: JOINT_POSITION_NAMES.length, minRequired: JOINT_POSITION_MIN,
    note: `tim duoc ${foundCount}/${JOINT_POSITION_NAMES.length} khop${missing.length ? ` — thieu: ${missing.join(', ')}` : ''}`,
  });
}

/** 20. Detect Character Orientation — huong nhan vat tu huong ban chan
 *  (ngon chan - co chan) chieu len mat XZ; goc 0 = mat +Z (truoc). */
export function detectCharacterOrientation(mesh, pre = null) {
  const m = pre ?? measure(mesh);
  const dirs = [];
  for (const side of ['L', 'R']) {
    const ankle = lmEntry(m, `ankle_${side}`);
    const toe = lmEntry(m, `toe_${side}`);
    if (isMeasured(ankle) && toe) {
      const d = [toe.pos[0] - ankle.pos[0], 0, toe.pos[2] - ankle.pos[2]];
      if (vLen(d) > 1e-6) dirs.push(d);
    }
  }
  const center = [m.centerX, m.groundY + m.heightM / 2, m.centerZ];
  if (dirs.length === 0) {
    return det('pass', true, center, 0.5, 0, 'deg', {
      label: 'Character Orientation', facing: 'front (+Z, gia dinh)',
      angleDeg: 0,
      note: 'chan chua do that — gia dinh mat +Z theo quy uoc (confidence 0.50)',
    });
  }
  const avg = vNorm([dirs.reduce((a, d) => a + d[0], 0) / dirs.length, 0, dirs.reduce((a, d) => a + d[2], 0) / dirs.length]);
  const angleDeg = Math.round((Math.atan2(avg[0], avg[2]) * 180) / Math.PI);
  const abs = Math.abs(angleDeg);
  const facing = abs <= 45 ? 'front (+Z)' : abs >= 135 ? 'back (-Z)' : angleDeg > 0 ? 'right (+X)' : 'left (-X)';
  return det('pass', true, center, 0.9, angleDeg, 'deg', {
    label: 'Character Orientation', facing, angleDeg,
    note: `mat ve ${facing} (goc ${angleDeg} do, do tu ban chan do that)`,
  });
}

// Bang detector de detectAllCharacter chay 1 lan.
export const DETECTION_RUN = Object.freeze([
  ['characterMesh', detectCharacterMesh], ['bodyParts', detectBodyParts],
  ['head', detectHead], ['neck', detectNeck], ['shoulder', detectShoulder],
  ['elbow', detectElbow], ['wrist', detectWrist], ['hand', detectHand],
  ['fingers', detectFingers], ['pelvis', detectPelvis], ['hip', detectHip],
  ['knee', detectKnee], ['ankle', detectAnkle], ['foot', detectFoot],
  ['toe', detectToe], ['leftSide', detectLeftSide], ['rightSide', detectRightSide],
  ['symmetry', detectSymmetry], ['jointPositions', detectJointPositions],
  ['orientation', detectCharacterOrientation],
]);

/**
 * detectAllCharacter(mesh) => {results, found, missing, skipped, total,
 *   jointsFound, heightM, landmarks, progress, status}
 * Chay het 20 muc 1 lan (do landmark 1 lan roi truyen xuong). status:
 * 'pass' neu khong muc nao fail; 'partial' neu co muc fail (van co bang
 * day du de generate dung vi tri uoc luong). Nem loi neu mesh khong hop le.
 */
export function detectAllCharacter(mesh) {
  const m = measure(mesh); // nem loi neu mesh sai — de runFullAutoRig bat
  const results = {};
  const progress = [];
  for (const [id, fn] of DETECTION_RUN) {
    const r = fn(mesh, m);
    results[id] = r;
    progress.push({ item: id, status: r.status });
  }
  const found = progress.filter((p) => p.status === 'pass').length;
  const missing = progress.filter((p) => p.status === 'fail').map((p) => p.item);
  const skipped = progress.filter((p) => p.status === 'skipped').map((p) => p.item);
  return {
    results, found, missing, skipped, total: DETECTION_RUN.length,
    jointsFound: results.jointPositions.value,
    heightM: round3(m.heightM), landmarks: m.landmarks,
    progress,
    status: missing.length === 0 ? 'pass' : 'partial',
  };
}

// ===========================================================================
// B. AUTO SKELETON GENERATE (15 muc)
// Moi ham: generateX(skeleton, measured, opts?) — skeleton {bones:[]} (co the
//   rong), measured = ket qua measureLandmarks() (co heightM/centerX/
//   centerZ/groundY/landmarks) hoac ket qua detectAllCharacter() (se duoc
//   giai quyet lai tu mesh o generateFullSkeleton). Tra item chuan +
//   {skeleton (copy moi), created:[ten xuong]}. Khop chi uoc luong (inferred)
//   van tao xuong o vi tri uoc luong + warning. Loi khi: trung ten, thieu
//   parent — tra status 'fail', skeleton giu nguyen.
// ===========================================================================

/** Lay dict landmark tu measured (measureLandmarks) hoac detectAll output. */
function landmarksOf(measured) {
  if (!measured || typeof measured !== 'object') return {};
  if (measured.landmarks && typeof measured.landmarks === 'object') return measured.landmarks;
  return measured;
}
/** Vi tri landmark; fallback neu khong co. */
function genPos(measured, name, fallback) {
  const e = lmEntry(measured, name);
  if (e) return [...e.pos];
  return [...fallback];
}
/** Warning neu landmark chi la uoc luong (part thieu). */
function genWarn(measured, name) {
  const e = lmEntry(measured, name);
  if (e && isInferred(e)) return `${name}: vi tri uoc luong tu ti le (${e.source}) — part khong do that`;
  if (!e) return `${name}: khong co landmark — dung vi tri mac dinh`;
  return null;
}
function collectWarns(measured, names) {
  return names.map((n) => genWarn(measured, n)).filter(Boolean);
}
/** Tao tuan tu nhieu xuong bang createBone (27); loi thi dung, tra ban loi. */
function buildBones(skeleton, specs) {
  let skel;
  try { skel = normalizeSkeleton(skeleton ?? { bones: [] }).skeleton; }
  catch (e) { return { ok: false, skeleton: null, created: [], error: e.message }; }
  const created = [];
  for (const spec of specs) {
    const r = createBone(skel, spec);
    if (!r.ok) return { ok: false, skeleton: skel, created, error: r.errors.join('; ') };
    skel = r.skeleton;
    // createBone (27) khong giu spec.deform -> ap lai o day.
    if (spec.deform !== undefined) {
      const made = skel.bones.find((x) => x.name === spec.name);
      if (made) made.deform = !!spec.deform;
    }
    created.push(spec.name);
  }
  return { ok: true, skeleton: skel, created };
}
function genResult(ok, skeleton, created, warnings, extraDetails = {}) {
  return item(ok ? 'pass' : 'fail', created.length, 'bones',
    { warnings, ...extraDetails }, { skeleton, created });
}
function genFail(skeleton, error) {
  let copy = null;
  try { copy = normalizeSkeleton(skeleton ?? { bones: [] }).skeleton; } catch { copy = { bones: [] }; }
  return item('fail', 0, 'bones', { error }, { skeleton: copy, created: [] });
}
function heightOf(measured) {
  return typeof measured?.heightM === 'number' && measured.heightM > 0 ? measured.heightM : 1.7;
}
function centerOf(measured) {
  return [
    typeof measured?.centerX === 'number' ? measured.centerX : 0,
    typeof measured?.groundY === 'number' ? measured.groundY : 0,
    typeof measured?.centerZ === 'number' ? measured.centerZ : 0,
  ];
}
function lenOr(a, b, fallback) {
  if (!a || !b) return fallback;
  const d = vDist(a, b);
  return d > 1e-4 ? d : fallback;
}

/** 1. Generate Root — xuong goc tai tam mat dat. */
export function generateRoot(skeleton, measured, opts = {}) {
  const [cx, groundY, cz] = centerOf(measured);
  const r = buildBones(skeleton, [
    { name: 'root', parent: null, pos: [cx, groundY, cz], lengthM: 0.1, role: 'root' },
  ]);
  if (!r.ok) return genFail(skeleton, r.error);
  return genResult(true, r.skeleton, r.created, [], { position: [cx, groundY, cz] });
}

/** 2. Generate Hips — tam xuong chau. */
export function generateHips(skeleton, measured, opts = {}) {
  const lm = landmarksOf(measured);
  const pos = genPos(lm, 'hipsCenter', [centerOf(measured)[0], 0.53 * heightOf(measured), centerOf(measured)[2]]);
  const len = lenOr(pos, lmPos(lm, 'spine'), 0.15);
  const r = buildBones(skeleton, [
    { name: 'hips', parent: 'root', pos, lengthM: len, role: 'deform', deform: true },
  ]);
  if (!r.ok) return genFail(skeleton, r.error);
  return genResult(true, r.skeleton, r.created, collectWarns(lm, ['hipsCenter']), { position: pos });
}

/** 3. Generate Spine — dot song giua. */
export function generateSpine(skeleton, measured, opts = {}) {
  const lm = landmarksOf(measured);
  const pos = genPos(lm, 'spine', [centerOf(measured)[0], 0.68 * heightOf(measured), centerOf(measured)[2]]);
  const len = lenOr(pos, lmPos(lm, 'chest'), 0.25);
  const r = buildBones(skeleton, [
    { name: 'spine', parent: 'hips', pos, lengthM: len, role: 'deform', deform: true },
  ]);
  if (!r.ok) return genFail(skeleton, r.error);
  return genResult(true, r.skeleton, r.created, collectWarns(lm, ['spine']), { position: pos });
}

/** 4. Generate Chest — nguc. */
export function generateChest(skeleton, measured, opts = {}) {
  const lm = landmarksOf(measured);
  const pos = genPos(lm, 'chest', [centerOf(measured)[0], 0.78 * heightOf(measured), centerOf(measured)[2]]);
  const len = lenOr(pos, lmPos(lm, 'neck'), 0.15);
  const r = buildBones(skeleton, [
    { name: 'chest', parent: 'spine', pos, lengthM: len, role: 'deform', deform: true },
  ]);
  if (!r.ok) return genFail(skeleton, r.error);
  return genResult(true, r.skeleton, r.created, collectWarns(lm, ['chest']), { position: pos });
}

/** 5. Generate Neck — co. */
export function generateNeck(skeleton, measured, opts = {}) {
  const lm = landmarksOf(measured);
  const pos = genPos(lm, 'neck', [centerOf(measured)[0], 0.87 * heightOf(measured), centerOf(measured)[2]]);
  const len = lenOr(pos, lmPos(lm, 'headCenter'), 0.1);
  const r = buildBones(skeleton, [
    { name: 'neck', parent: 'chest', pos, lengthM: len, role: 'deform', deform: true },
  ]);
  if (!r.ok) return genFail(skeleton, r.error);
  return genResult(true, r.skeleton, r.created, collectWarns(lm, ['neck']), { position: pos });
}

/** 6. Generate Head — dau. */
export function generateHead(skeleton, measured, opts = {}) {
  const lm = landmarksOf(measured);
  const H = heightOf(measured);
  const pos = genPos(lm, 'headCenter', [centerOf(measured)[0], 0.935 * H, centerOf(measured)[2]]);
  const top = lmPos(lm, 'headTop');
  const len = top ? Math.max(0.05, 2 * vDist(pos, top)) : 0.13 * H;
  const r = buildBones(skeleton, [
    { name: 'head', parent: 'neck', pos, lengthM: len, role: 'deform', deform: true },
  ]);
  if (!r.ok) return genFail(skeleton, r.error);
  return genResult(true, r.skeleton, r.created, collectWarns(lm, ['headCenter']), { position: pos });
}

/** 7. Generate Arms — 2 tay, moi ben 4 xuong: shoulder, upperArm, lowerArm (hinge z), hand. */
export function generateArms(skeleton, measured, opts = {}) {
  const lm = landmarksOf(measured);
  const specs = [];
  const warns = [];
  for (const side of ['L', 'R']) {
    const sh = genPos(lm, `shoulder_${side}`, [centerOf(measured)[0] + (side === 'L' ? -0.2 : 0.2), 0.83 * heightOf(measured), centerOf(measured)[2]]);
    const el = genPos(lm, `elbow_${side}`, sh);
    const wr = genPos(lm, `wrist_${side}`, el);
    warns.push(...collectWarns(lm, [`shoulder_${side}`, `elbow_${side}`, `wrist_${side}`]));
    specs.push(
      { name: `shoulder_${side}`, parent: 'chest', pos: sh, lengthM: 0.06, role: 'bone' },
      { name: `upperArm_${side}`, parent: `shoulder_${side}`, pos: sh, lengthM: lenOr(sh, el, 0.28), role: 'deform', deform: true },
      { name: `lowerArm_${side}`, parent: `upperArm_${side}`, pos: el, lengthM: lenOr(el, wr, 0.26), role: 'deform', deform: true, hingeAxis: 'z', minDeg: 0, maxDeg: 145 },
      { name: `hand_${side}`, parent: `lowerArm_${side}`, pos: wr, lengthM: 0.08, role: 'deform', deform: true },
    );
  }
  const r = buildBones(skeleton, specs);
  if (!r.ok) return genFail(skeleton, r.error);
  return genResult(true, r.skeleton, r.created, warns);
}

/** 8. Generate Fingers — moi ban tay 5 ngon x 2 dot = 20 xuong. Vi tri uoc
 *  luong tu co tay + huong cang tay (ngon tay khong do duoc tu bbox — xem
 *  detectFingers); do dai ngon ti le chieu cao. */
export const FINGER_DEFS = Object.freeze([
  { key: 'thumb', spread: 0.035, length: 0.05 },
  { key: 'index', spread: 0.018, length: 0.08 },
  { key: 'middle', spread: 0, length: 0.09 },
  { key: 'ring', spread: -0.018, length: 0.085 },
  { key: 'pinky', spread: -0.035, length: 0.065 },
]);
export function generateFingers(skeleton, measured, opts = {}) {
  const lm = landmarksOf(measured);
  const scale = heightOf(measured) / 1.7;
  const specs = [];
  const warns = ['fingers: vi tri uoc luong tu co tay + huong cang tay (ngon tay khong do duoc tu bbox)'];
  for (const side of ['L', 'R']) {
    const wr = genPos(lm, `wrist_${side}`, [0, 0, 0]);
    const el = genPos(lm, `elbow_${side}`, wr);
    const dir = vNorm(vSub(wr, el)) || [0, -1, 0];
    warns.push(...collectWarns(lm, [`wrist_${side}`, `elbow_${side}`]));
    for (const f of FINGER_DEFS) {
      const base = [wr[0], wr[1], wr[2] + f.spread * scale];
      const segLen = f.length * scale;
      specs.push(
        { name: `${f.key}_${side}_1`, parent: `hand_${side}`, pos: base, lengthM: segLen * 0.55, role: 'deform', deform: true },
        { name: `${f.key}_${side}_2`, parent: `${f.key}_${side}_1`, pos: vAdd(base, vScale(dir, segLen * 0.55)), lengthM: segLen * 0.45, role: 'deform', deform: true },
      );
    }
  }
  const r = buildBones(skeleton, specs);
  if (!r.ok) return genFail(skeleton, r.error);
  return genResult(true, r.skeleton, r.created, warns);
}

/** 9. Generate Legs — 2 chan, moi ben 2 xuong: upperLeg, lowerLeg (hinge x). */
export function generateLegs(skeleton, measured, opts = {}) {
  const lm = landmarksOf(measured);
  const specs = [];
  const warns = [];
  for (const side of ['L', 'R']) {
    const hip = genPos(lm, `hip_${side}`, [centerOf(measured)[0] + (side === 'L' ? -0.1 : 0.1), 0.53 * heightOf(measured), centerOf(measured)[2]]);
    const knee = genPos(lm, `knee_${side}`, hip);
    const ank = genPos(lm, `ankle_${side}`, knee);
    warns.push(...collectWarns(lm, [`hip_${side}`, `knee_${side}`, `ankle_${side}`]));
    specs.push(
      { name: `upperLeg_${side}`, parent: 'hips', pos: hip, lengthM: lenOr(hip, knee, 0.45), role: 'deform', deform: true },
      { name: `lowerLeg_${side}`, parent: `upperLeg_${side}`, pos: knee, lengthM: lenOr(knee, ank, 0.45), role: 'deform', deform: true, hingeAxis: 'x', minDeg: 0, maxDeg: 135 },
    );
  }
  const r = buildBones(skeleton, specs);
  if (!r.ok) return genFail(skeleton, r.error);
  return genResult(true, r.skeleton, r.created, warns);
}

/** 10. Generate Feet — 2 ban chan, moi ben: foot (o co chan), toe. */
export function generateFeet(skeleton, measured, opts = {}) {
  const lm = landmarksOf(measured);
  const scale = heightOf(measured) / 1.7;
  const specs = [];
  const warns = [];
  for (const side of ['L', 'R']) {
    const ank = genPos(lm, `ankle_${side}`, [0, 0.07 * heightOf(measured), 0]);
    const foot = genPos(lm, `foot_${side}`, ank);
    warns.push(...collectWarns(lm, [`ankle_${side}`, `foot_${side}`]));
    specs.push(
      { name: `foot_${side}`, parent: `lowerLeg_${side}`, pos: ank, lengthM: Math.max(0.02, lenOr(ank, foot, 0.12)), role: 'deform', deform: true },
      { name: `toe_${side}`, parent: `foot_${side}`, pos: foot, lengthM: 0.06 * scale, role: 'deform', deform: true },
    );
  }
  const r = buildBones(skeleton, specs);
  if (!r.ok) return genFail(skeleton, r.error);
  return genResult(true, r.skeleton, r.created, warns);
}

/** 11. Generate Twist Bones — 8 xuong van: moi doan tay/chan 1 xuong van
 *  (upperArm/lowerArm/upperLeg/lowerLeg x 2 ben), o giua doan, role helper. */
export function generateTwistBones(skeleton, measured, opts = {}) {
  const lm = landmarksOf(measured);
  const segments = [
    ['upperArm', 'upperArm', 'shoulder', 'elbow'],
    ['lowerArm', 'lowerArm', 'elbow', 'wrist'],
    ['upperLeg', 'upperLeg', 'hip', 'knee'],
    ['lowerLeg', 'lowerLeg', 'knee', 'ankle'],
  ];
  const specs = [];
  const warns = [];
  for (const side of ['L', 'R']) {
    for (const [seg, boneName, aName, bName] of segments) {
      const a = genPos(lm, `${aName}_${side}`, [0, 0, 0]);
      const b = genPos(lm, `${bName}_${side}`, a);
      const segLen = vDist(a, b);
      specs.push({
        name: `${boneName}Twist_${side}`, parent: `${boneName}_${side}`,
        pos: vMid(a, b), lengthM: Math.max(0.02, segLen / 2), role: 'helper',
      });
    }
    warns.push(...collectWarns(lm, [`shoulder_${side}`, `elbow_${side}`, `wrist_${side}`, `hip_${side}`, `knee_${side}`, `ankle_${side}`]));
  }
  const r = buildBones(skeleton, specs);
  if (!r.ok) return genFail(skeleton, r.error);
  return genResult(true, r.skeleton, r.created, warns);
}

/** 12. Generate Facial Bones — 5 xuong: jaw, eye_L/R, brow_L/R (uoc luong
 *  tu tam dau + kich thuoc dau). */
export function generateFacialBones(skeleton, measured, opts = {}) {
  const lm = landmarksOf(measured);
  const H = heightOf(measured);
  const headC = genPos(lm, 'headCenter', [centerOf(measured)[0], 0.935 * H, centerOf(measured)[2]]);
  const top = lmPos(lm, 'headTop');
  const headSize = top ? Math.max(0.05, 2 * vDist(headC, top)) : 0.13 * H;
  const off = (dx, dy, dz) => [headC[0] + dx * headSize, headC[1] + dy * headSize, headC[2] + dz * headSize];
  const specs = [
    { name: 'jaw', parent: 'head', pos: off(0, -0.35, 0.3), lengthM: 0.04, role: 'helper' },
    { name: 'eye_L', parent: 'head', pos: off(-0.22, 0.15, 0.4), lengthM: 0.03, role: 'helper' },
    { name: 'eye_R', parent: 'head', pos: off(0.22, 0.15, 0.4), lengthM: 0.03, role: 'helper' },
    { name: 'brow_L', parent: 'head', pos: off(-0.22, 0.32, 0.38), lengthM: 0.03, role: 'helper' },
    { name: 'brow_R', parent: 'head', pos: off(0.22, 0.32, 0.38), lengthM: 0.03, role: 'helper' },
  ];
  const r = buildBones(skeleton, specs);
  if (!r.ok) return genFail(skeleton, r.error);
  return genResult(true, r.skeleton, r.created,
    [...collectWarns(lm, ['headCenter']), 'facial: vi tri mat/lay uoc luong tu tam dau + kich thuoc dau (khong do that tung net mat)']);
}

/** 13. Generate Auxiliary Bones — 4 xuong phu: clavicle_L/R, spineLower, chestUpper. */
export function generateAuxiliaryBones(skeleton, measured, opts = {}) {
  const lm = landmarksOf(measured);
  const specs = [];
  const warns = [];
  for (const side of ['L', 'R']) {
    const chest = genPos(lm, 'chest', [0, 0, 0]);
    const sh = genPos(lm, `shoulder_${side}`, chest);
    specs.push({
      name: `clavicle_${side}`, parent: 'chest', pos: vMid(chest, sh),
      lengthM: Math.max(0.02, vDist(chest, sh) * 0.6), role: 'helper',
    });
    warns.push(...collectWarns(lm, [`chest`, `shoulder_${side}`]));
  }
  const hips = genPos(lm, 'hipsCenter', [0, 0, 0]);
  const spine = genPos(lm, 'spine', hips);
  const chestP = genPos(lm, 'chest', spine);
  const neck = genPos(lm, 'neck', chestP);
  specs.push(
    { name: 'spineLower', parent: 'hips', pos: vMid(hips, spine), lengthM: Math.max(0.02, vDist(hips, spine) / 2), role: 'helper' },
    { name: 'chestUpper', parent: 'chest', pos: vMid(chestP, neck), lengthM: Math.max(0.02, vDist(chestP, neck) / 2), role: 'helper' },
  );
  const r = buildBones(skeleton, specs);
  if (!r.ok) return genFail(skeleton, r.error);
  return genResult(true, r.skeleton, r.created, warns);
}

/** 14. Generate Weapon Bones — 3 xuong: weapon_L/R (o tay), sheath (o hong). */
export function generateWeaponBones(skeleton, measured, opts = {}) {
  const lm = landmarksOf(measured);
  const scale = heightOf(measured) / 1.7;
  const specs = [];
  const warns = [];
  for (const side of ['L', 'R']) {
    const wr = genPos(lm, `wrist_${side}`, [0, 0, 0]);
    specs.push({
      name: `weapon_${side}`, parent: `hand_${side}`,
      pos: [wr[0], wr[1], wr[2] + 0.12 * scale], lengthM: 0.3 * scale, role: 'helper',
    });
    warns.push(...collectWarns(lm, [`wrist_${side}`]));
  }
  const hips = genPos(lm, 'hipsCenter', [centerOf(measured)[0], 0.53 * heightOf(measured), centerOf(measured)[2]]);
  specs.push({
    name: 'sheath', parent: 'hips',
    pos: [hips[0] - 0.12 * scale, hips[1], hips[2] - 0.06 * scale],
    lengthM: 0.25 * scale, role: 'helper',
  });
  const r = buildBones(skeleton, specs);
  if (!r.ok) return genFail(skeleton, r.error);
  return genResult(true, r.skeleton, r.created, warns,
    { note: 'weapon/sheath la xuong phu cho dao/kiem — khong co vu khi that trong mesh, vi tri dat theo tay/hong' });
}

/** 15. Generate Hair bones — chuoi 3 xuong toc tu dinh dau len tren. */
export function generateHairBones(skeleton, measured, opts = {}) {
  const lm = landmarksOf(measured);
  const scale = heightOf(measured) / 1.7;
  const top = lmPos(lm, 'headTop') ?? genPos(lm, 'headCenter', [0, 1.7, 0]);
  const step = 0.08 * scale;
  const specs = [0, 1, 2].map((i) => ({
    name: `hair_0${i + 1}`, parent: i === 0 ? 'head' : `hair_0${i}`,
    pos: [top[0], top[1] + step * i, top[2]], lengthM: step, role: 'helper',
  }));
  const r = buildBones(skeleton, specs);
  if (!r.ok) return genFail(skeleton, r.error);
  return genResult(true, r.skeleton, r.created, collectWarns(lm, ['headTop']));
}

// Thu tu tao xuong day du (root -> ... -> hair).
export const SKELETON_GENERATORS = Object.freeze([
  ['root', generateRoot], ['hips', generateHips], ['spine', generateSpine],
  ['chest', generateChest], ['neck', generateNeck], ['head', generateHead],
  ['arms', generateArms], ['fingers', generateFingers], ['legs', generateLegs],
  ['feet', generateFeet], ['twistBones', generateTwistBones],
  ['facialBones', generateFacialBones], ['auxiliaryBones', generateAuxiliaryBones],
  ['weaponBones', generateWeaponBones], ['hairBones', generateHairBones],
]);

/**
 * generateFullSkeleton(mesh, detected, opts={}) => {status, skeleton, created,
 *   totalBones, steps, value, unit, details}
 * Tao du bo xuong theo thu tu root->hair; kiem khong trung ten + validate
 * cau truc (27 validateSkeleton). detected: ket qua measureLandmarks() hoac
 * detectAllCharacter() (neu chi co landmarks thi do lai tu mesh). Dung o
 * buoc loi nao thi tra status 'fail' + failedStep.
 * opts: {includeWeapon:true, includeHair:true} — tat 1 nhom thi bo qua muc do.
 */
export function generateFullSkeleton(mesh, detected, opts = {}) {
  let m;
  try {
    if (detected && typeof detected.heightM === 'number' && typeof detected.centerX === 'number' && detected.landmarks) {
      m = detected; // ket qua measureLandmarks day du
    } else if (mesh) {
      m = measure(mesh); // detectAll output hoac khong co detected: do lai
    } else {
      throw new Error('generateFullSkeleton: can mesh hoac detected (ket qua measureLandmarks/detectAllCharacter)');
    }
  } catch (e) {
    return item('fail', 0, 'bones', { error: e.message }, { skeleton: { bones: [] }, created: [], totalBones: 0, steps: [], failedStep: 'measure' });
  }
  const includeWeapon = opts.includeWeapon !== false;
  const includeHair = opts.includeHair !== false;
  let skel = { bones: [] };
  const steps = [];
  const allCreated = [];
  const warnings = [];
  for (const [name, fn] of SKELETON_GENERATORS) {
    if (name === 'weaponBones' && !includeWeapon) { steps.push({ step: name, status: 'skipped', created: [] }); continue; }
    if (name === 'hairBones' && !includeHair) { steps.push({ step: name, status: 'skipped', created: [] }); continue; }
    const r = fn(skel, m, opts);
    steps.push({ step: name, status: r.status, created: r.created, warnings: r.details.warnings ?? [] });
    if (r.status !== 'pass') {
      return item('fail', allCreated.length, 'bones',
        { error: r.details.error || `buoc ${name} that bai`, warnings },
        { skeleton: skel, created: allCreated, totalBones: allCreated.length, steps, failedStep: name });
    }
    skel = r.skeleton;
    allCreated.push(...r.created);
    warnings.push(...(r.details.warnings ?? []));
  }
  // Kiem khong trung ten + validate cau truc.
  const names = skel.bones.map((b) => b.name);
  const dupes = names.filter((n, i) => names.indexOf(n) !== i);
  const v = validateSkeleton(skel);
  const errors = [...(dupes.length ? [`ten xuong trung: ${[...new Set(dupes)].join(', ')}`] : []), ...v.errors];
  if (errors.length > 0) {
    return item('fail', allCreated.length, 'bones', { validationErrors: errors, warnings },
      { skeleton: skel, created: allCreated, totalBones: allCreated.length, steps, failedStep: 'validate' });
  }
  return item('pass', allCreated.length, 'bones', { warnings },
    { skeleton: skel, created: allCreated, totalBones: allCreated.length, steps });
}

// ===========================================================================
// C. AUTO RIG CONFIGURATION (12 muc)
// Moi ham: autoX(rig) — rig = {skeleton, shapes?, constraints?, drivers?,
//   ikChains?, fkChains?, ikfk?, poleVectors?, layers?, deformBones?, mesh?}
// Tra item chuan + {rig (copy moi, khong mutate input), before, after}.
// Loi khi thieu du lieu tien quyet (vd IK can xuong tay/chan) thi tra
// status 'fail' + error ro rang, rig giu nguyen.
// ===========================================================================

function rigCopy(rig) { return deepCopy(rig ?? {}); }
function rigSkeleton(rig) {
  if (!rig || !rig.skeleton || !Array.isArray(rig.skeleton.bones)) {
    throw new Error('rig can skeleton.bones[]');
  }
  return rig.skeleton;
}
function boneByName(skel, name) { return skel.bones.find((b) => b.name === name) ?? null; }
function requireBones(skel, names, step) {
  const missing = names.filter((n) => !boneByName(skel, n));
  if (missing.length > 0) throw new Error(`${step}: thieu xuong: ${missing.join(', ')}`);
}
function configFail(rig, error) {
  return item('fail', 0, '', { error }, { rig: rigCopy(rig), before: null, after: null });
}

/** Chuoi IK chuan: 2 tay + 2 chan (dinh nghia chung cho IK/FK/pole/constraints/drivers). */
export const IK_CHAIN_DEFS = Object.freeze([
  Object.freeze({ id: 'arm_L', root: 'upperArm_L', mid: 'lowerArm_L', end: 'hand_L', joint: 'elbow' }),
  Object.freeze({ id: 'arm_R', root: 'upperArm_R', mid: 'lowerArm_R', end: 'hand_R', joint: 'elbow' }),
  Object.freeze({ id: 'leg_L', root: 'upperLeg_L', mid: 'lowerLeg_L', end: 'foot_L', joint: 'knee' }),
  Object.freeze({ id: 'leg_R', root: 'upperLeg_R', mid: 'lowerLeg_R', end: 'foot_R', joint: 'knee' }),
]);
function chainBoneNames() {
  const out = [];
  for (const c of IK_CHAIN_DEFS) out.push(c.root, c.mid, c.end);
  return out;
}
function limitsForJoint(joint) {
  try {
    const lim = jointLimitsFor(joint);
    if (lim.minBendDeg !== undefined) return { minDeg: lim.minBendDeg, maxDeg: lim.maxBendDeg };
    return { minDeg: lim.minDeg, maxDeg: lim.maxDeg };
  } catch {
    return joint === 'elbow' ? { minDeg: 0, maxDeg: 145 } : { minDeg: 0, maxDeg: 135 };
  }
}

/** Huong xuong: toi con dau tien; neu khong co con thi tu cha toi xuong; mac dinh +Y.
 *  (Ban sao logic 27-bone-factory, vi boneDirection khong export.) */
function boneDirectionOf(skel, bone) {
  const kids = skel.bones.filter((b) => b.parent === bone.name);
  if (kids.length > 0) {
    const d = vNorm(vSub(kids[0].pos, bone.pos));
    if (d) return d;
  }
  if (bone.parent) {
    const p = skel.bones.find((b) => b.name === bone.parent);
    if (p) {
      const d = vNorm(vSub(bone.pos, p.pos));
      if (d) return d;
    }
  }
  return [0, 1, 0];
}

/** 1. Auto Bone Roll — hinge -> roll 0 (27b); xuong thuong -> roll tu huong (27). */
export function autoBoneRollSetup(rig) {
  try {
    const beforeCount = rigSkeleton(rig).bones.filter((b) => b.rollDeg !== 0).length;
    let skel = normalizeSkeleton(rigSkeleton(rig)).skeleton;
    const r1 = autoBoneRoll(skel);
    if (!r1.ok) throw new Error(r1.errors.join('; '));
    skel = r1.skeleton;
    const changed = [...r1.adjusted];
    let maxDelta = 0;
    for (const b of [...skel.bones]) {
      if (b.hingeAxis) continue; // hinge giu roll 0
      const oldRoll = b.rollDeg;
      const r2 = setBoneOrientation(skel, b.name, boneDirectionOf(skel, b));
      if (!r2.ok) throw new Error(r2.errors.join('; '));
      skel = r2.skeleton;
      const delta = Math.abs(boneByName(skel, b.name).rollDeg - oldRoll);
      if (delta > 1e-9) { changed.push(b.name); maxDelta = Math.max(maxDelta, delta); }
    }
    const out = rigCopy(rig);
    out.skeleton = skel;
    const afterCount = skel.bones.filter((b) => b.rollDeg !== 0).length;
    return item('pass', changed.length, 'bones',
      { changed, maxDeltaDeg: round3(maxDelta), hingeZeroed: r1.adjusted },
      { rig: out, before: { nonZeroRoll: beforeCount }, after: { nonZeroRoll: afterCount, changed: changed.length } });
  } catch (e) { return configFail(rig, e.message); }
}

/** Xuong nao deform mesh: chuoi chinh + twist + jaw + hair; control/mechanism/root/weapon/sheath thi khong. */
export function isDeformBone(bone) {
  if (!bone || typeof bone.name !== 'string') return false;
  if (bone.role === 'deform') return true;
  if (bone.role === 'control' || bone.role === 'mechanism' || bone.role === 'root' || bone.role === 'master') return false;
  const n = bone.name;
  if (n.includes('Twist') || n === 'jaw' || /^hair_/.test(n)) return true;
  // Chuoi chinh (shoulder/clavicle la xuong phu noi, khong deform;
  // spineLower/chestUpper la doan cot song/nguc nen deform theo prefix spine/chest).
  return /^(hips|spine|chest|neck|head|upperArm_|lowerArm_|hand_|upperLeg_|lowerLeg_|foot_|toe_|thumb_|index_|middle_|ring_|pinky_)/.test(n);
}

/** 2. Auto Deform Setup — danh dau deform=true cho xuong bien dang mesh. */
export function autoDeformSetup(rig) {
  try {
    const skel = normalizeSkeleton(rigSkeleton(rig)).skeleton;
    const before = skel.bones.filter((b) => b.deform === true).length;
    const deformBones = [];
    for (const b of skel.bones) {
      b.deform = isDeformBone(b);
      if (b.deform) deformBones.push(b.name);
    }
    const out = rigCopy(rig);
    out.skeleton = skel;
    out.deformBones = deformBones;
    return item('pass', deformBones.length, 'bones', { deformBones },
      { rig: out, before: { deformCount: before }, after: { deformCount: deformBones.length } });
  } catch (e) { return configFail(rig, e.message); }
}

/** 3. Auto IK Setup — 4 chuoi IK (2 tay + 2 chan) + xuong target IK. */
export function autoIKSetup(rig) {
  try {
    const skel = normalizeSkeleton(rigSkeleton(rig)).skeleton;
    requireBones(skel, chainBoneNames(), 'autoIKSetup');
    const before = Object.keys(rig.ikChains ?? {}).length;
    const chains = {};
    let cur = skel;
    for (const c of IK_CHAIN_DEFS) {
      const limits = limitsForJoint(c.joint);
      chains[c.id] = {
        root: c.root, mid: c.mid, end: c.end, effector: c.end,
        joint: c.joint, limits, type: 'ik',
      };
      // Xuong target IK (dieu khien) tai vi tri end — tao 1 lan, co roi thi bo qua.
      const targetName = `IK_${c.id}`;
      if (!boneByName(cur, targetName)) {
        const endBone = boneByName(cur, c.end);
        const r = createBone(cur, {
          name: targetName, parent: 'root', pos: [...endBone.pos],
          lengthM: 0.08, role: 'control',
        });
        if (!r.ok) throw new Error(r.errors.join('; '));
        cur = r.skeleton;
      }
    }
    const out = rigCopy(rig);
    out.skeleton = cur;
    out.skeleton.ikChains = deepCopy(chains);
    out.ikChains = deepCopy(chains);
    return item('pass', Object.keys(chains).length, 'chains', { chains: Object.keys(chains) },
      { rig: out, before: { chains: before }, after: { chains: Object.keys(chains).length } });
  } catch (e) { return configFail(rig, e.message); }
}

/** 4. Auto FK Setup — 4 chuoi FK song song voi IK (cung root/mid/end). */
export function autoFKSetup(rig) {
  try {
    const skel = normalizeSkeleton(rigSkeleton(rig)).skeleton;
    requireBones(skel, chainBoneNames(), 'autoFKSetup');
    const before = Object.keys(rig.fkChains ?? {}).length;
    const chains = {};
    for (const c of IK_CHAIN_DEFS) {
      chains[c.id] = { root: c.root, mid: c.mid, end: c.end, joint: c.joint, type: 'fk' };
    }
    const out = rigCopy(rig);
    out.skeleton = skel;
    for (const name of chainBoneNames()) {
      const b = boneByName(out.skeleton, name);
      if (b) b.fk = true;
    }
    out.fkChains = deepCopy(chains);
    return item('pass', Object.keys(chains).length, 'chains', { chains: Object.keys(chains) },
      { rig: out, before: { chains: before }, after: { chains: Object.keys(chains).length } });
  } catch (e) { return configFail(rig, e.message); }
}

/** 5. Auto IK/FK Switching — cong tac blend IK/FK (0 = FK, 1 = IK) + xuong dieu khien CTRL_IKFK. */
export function autoIKFKSwitching(rig) {
  try {
    const skel = normalizeSkeleton(rigSkeleton(rig)).skeleton;
    if (!rig.ikChains || Object.keys(rig.ikChains).length === 0) {
      throw new Error('autoIKFKSwitching: chay Auto IK Setup truoc (chua co ikChains)');
    }
    if (!rig.fkChains || Object.keys(rig.fkChains).length === 0) {
      throw new Error('autoIKFKSwitching: chay Auto FK Setup truoc (chua co fkChains)');
    }
    let cur = skel;
    if (!boneByName(cur, 'CTRL_IKFK')) {
      const hips = boneByName(cur, 'hips');
      const r = createBone(cur, {
        name: 'CTRL_IKFK', parent: 'root',
        pos: hips ? [...hips.pos] : [0, 1.0, 0],
        lengthM: 0.1, role: 'control',
      });
      if (!r.ok) throw new Error(r.errors.join('; '));
      cur = r.skeleton;
    }
    const chains = {};
    for (const c of IK_CHAIN_DEFS) chains[c.id] = { blend: 0, mode: 'fk' };
    const out = rigCopy(rig);
    out.skeleton = cur;
    out.ikfk = { controlBone: 'CTRL_IKFK', defaultMode: 'fk', chains };
    return item('pass', Object.keys(chains).length, 'chains',
      { controlBone: 'CTRL_IKFK', defaultMode: 'fk', note: 'blend 0 = FK, 1 = IK' },
      { rig: out, before: { switches: 0 }, after: { switches: Object.keys(chains).length } });
  } catch (e) { return configFail(rig, e.message); }
}

/** 6. Auto Pole Vector — cuc pole = khop giua + huong gap (xa khoi day cung
 *  root->end), dai 0.5 do dai chuoi; tao xuong target pole. */
export function autoPoleVector(rig) {
  try {
    const skel = normalizeSkeleton(rigSkeleton(rig)).skeleton;
    if (!rig.ikChains || Object.keys(rig.ikChains).length === 0) {
      throw new Error('autoPoleVector: chay Auto IK Setup truoc (chua co ikChains)');
    }
    let cur = skel;
    const poles = {};
    for (const c of IK_CHAIN_DEFS) {
      const root = boneByName(cur, c.root);
      const mid = boneByName(cur, c.mid);
      const end = boneByName(cur, c.end);
      if (!root || !mid || !end) throw new Error(`autoPoleVector: thieu xuong chuoi ${c.id}`);
      const chordMid = vMid(root.pos, end.pos);
      let bend = vSub(mid.pos, chordMid);
      let bendMm = round3(vLen(bend) * 1000);
      let dir = vNorm(bend);
      if (!dir) {
        // Chuoi thang: mac dinh tay -> -Z (sau), chan -> +Z (truoc).
        dir = c.id.startsWith('arm') ? [0, 0, -1] : [0, 0, 1];
        bendMm = 0;
      }
      const chainLen = vDist(root.pos, end.pos);
      const polePos = vAdd(mid.pos, vScale(dir, 0.5 * chainLen));
      const targetName = `pole_${c.id}`;
      if (!boneByName(cur, targetName)) {
        const r = createBone(cur, {
          name: targetName, parent: 'root', pos: polePos, lengthM: 0.08, role: 'control',
        });
        if (!r.ok) throw new Error(r.errors.join('; '));
        cur = r.skeleton;
      }
      poles[c.id] = { pos: polePos.map(round3), target: targetName, bendMm, direction: dir.map(round3) };
    }
    const out = rigCopy(rig);
    out.skeleton = cur;
    out.poleVectors = poles;
    return item('pass', Object.keys(poles).length, 'poles', { poles },
      { rig: out, before: { poles: 0 }, after: { poles: Object.keys(poles).length } });
  } catch (e) { return configFail(rig, e.message); }
}

/** 7. Auto Controller Shapes — gan shape mac dinh theo role cho moi xuong (87). */
export function autoControllerShapes(rig) {
  try {
    const skel = normalizeSkeleton(rigSkeleton(rig)).skeleton;
    const before = Object.keys(rig.shapes ?? {}).length;
    const r = assignShapesForRoles(skel, rig.shapes ?? {});
    const out = rigCopy(rig);
    out.skeleton = skel;
    out.shapes = r.shapes;
    return item('pass', r.assigned, 'bones', { byRole: r.byRole },
      { rig: out, before: { shaped: before }, after: { shaped: r.assigned } });
  } catch (e) { return configFail(rig, e.message); }
}

/** 8. Auto Controller Colors — mau theo ben: L xanh, R do, C mau theo role (87). */
export function autoControllerColors(rig) {
  try {
    const skel = normalizeSkeleton(rigSkeleton(rig)).skeleton;
    const shapes = rig.shapes ?? {};
    if (Object.keys(shapes).length === 0) {
      throw new Error('autoControllerColors: chay Auto Controller Shapes truoc (chua co shapes)');
    }
    const out = rigCopy(rig);
    out.skeleton = skel;
    let colored = 0;
    for (const b of out.skeleton.bones) {
      const side = b.name.endsWith('_L') ? 'L' : b.name.endsWith('_R') ? 'R' : 'C';
      const color = side === 'C'
        ? (ROLE_SHAPE_COLORS[b.role ?? 'bone'] ?? SIDE_COLORS.C)
        : SIDE_COLORS[side];
      b.color = color;
      if (out.shapes[b.name]) { out.shapes[b.name].color = color; colored++; }
    }
    return item('pass', colored, 'bones', { colors: SIDE_COLORS },
      { rig: out, before: { colored: 0 }, after: { colored } });
  } catch (e) { return configFail(rig, e.message); }
}

/** 9. Auto Controller Layers — xep xuong vao layer theo role (deform 0,
 *  control 1, mechanism 2, helper 3, root/master 4). */
export function autoControllerLayers(rig) {
  try {
    const skel = normalizeSkeleton(rigSkeleton(rig)).skeleton;
    const out = rigCopy(rig);
    out.skeleton = skel;
    const layers = {};
    for (const b of out.skeleton.bones) {
      const layer = LAYER_BY_ROLE[b.role ?? 'bone'] ?? 0;
      b.layer = layer;
      (layers[layer] ?? (layers[layer] = [])).push(b.name);
    }
    out.layers = layers;
    const layerCount = Object.keys(layers).length;
    return item('pass', layerCount, 'layers',
      { layers: Object.fromEntries(Object.entries(layers).map(([k, v]) => [k, v.length])) },
      { rig: out, before: { layers: 0 }, after: { layers: layerCount } });
  } catch (e) { return configFail(rig, e.message); }
}

/** 10. Auto Constraints — 4 ikSolver (end -> IK target) + 4 limitRotation
 *  (khop giua, gioi han tu 46). */
export function autoConstraints(rig) {
  try {
    const skel = normalizeSkeleton(rigSkeleton(rig)).skeleton;
    if (!rig.ikChains || Object.keys(rig.ikChains).length === 0) {
      throw new Error('autoConstraints: chay Auto IK Setup truoc (chua co ikChains)');
    }
    const before = (rig.constraints ?? []).length;
    const made = [];
    for (const c of IK_CHAIN_DEFS) {
      made.push(createConstraint('ikSolver', {
        id: `ik_${c.id}`, source: c.end, target: `IK_${c.id}`, influence: 1,
      }));
      const limits = limitsForJoint(c.joint);
      made.push(createConstraint('limitRotation', {
        id: `limit_${c.id}`, source: c.mid, influence: 1,
        params: { minDeg: limits.minDeg, maxDeg: limits.maxDeg, joint: c.joint },
      }));
    }
    const out = rigCopy(rig);
    out.skeleton = skel;
    out.constraints = [...(rig.constraints ?? []), ...made];
    return item('pass', made.length, 'constraints',
      { types: { ikSolver: 4, limitRotation: 4 }, ids: made.map((c) => c.id) },
      { rig: out, before: { constraints: before }, after: { constraints: before + made.length } });
  } catch (e) { return configFail(rig, e.message); }
}

/** 11. Auto Driver Setup — 4 driver IK/FK blend (31): bien blend_<chuoi>
 *  tu CTRL_IKFK, bieu thuc la chinh bien do (validate + danh gia duoc). */
export function autoDriverSetup(rig) {
  try {
    const skel = normalizeSkeleton(rigSkeleton(rig)).skeleton;
    if (!rig.ikfk || !rig.ikfk.controlBone) {
      throw new Error('autoDriverSetup: chay Auto IK/FK Switching truoc (chua co ikfk)');
    }
    const before = (rig.drivers ?? []).length;
    const made = [];
    for (const c of IK_CHAIN_DEFS) {
      const varName = `blend_${c.id}`;
      const driver = createDriver({
        id: `driver_ikfk_${c.id}`,
        name: `IKFK ${c.id}`,
        target: { bone: rig.ikfk.controlBone, property: `ikfk_blend_${c.id}` },
        expression: varName,
        variables: [{ name: varName, type: 'single-property', source: { bone: rig.ikfk.controlBone, property: varName } }],
        description: `Blend IK/FK chuoi ${c.id}: 0 = FK, 1 = IK`,
      });
      made.push(driver);
    }
    const out = rigCopy(rig);
    out.skeleton = skel;
    out.drivers = [...(rig.drivers ?? []), ...made];
    return item('pass', made.length, 'drivers', { ids: made.map((d) => d.id) },
      { rig: out, before: { drivers: before }, after: { drivers: before + made.length } });
  } catch (e) { return configFail(rig, e.message); }
}

/** 12. Auto Rig Validation — kiem cuoi: 12 muc 90-91 (runAllErrorChecks) +
 *  cau truc skeleton (27 validateSkeleton). Khong co mesh thi cac muc 90-91
 *  skipped (ghi ro), chi con muc cau truc chay that. */
export function autoRigValidation(rig) {
  try {
    const skel = normalizeSkeleton(rigSkeleton(rig)).skeleton;
    const skelCheck = validateSkeleton(skel);
    let r91;
    try {
      r91 = runAllErrorChecks(rig);
    } catch (e) {
      r91 = { checks: [], totalScore: null, grade: '?', passed: 0, warned: 0, failed: 0, skipped: 0, summary: e.message };
    }
    const table = [
      ...(r91.checks ?? []).map((c) => ({
        id: c.id, name: c.name, severity: c.severity, score: c.score,
        skipped: !!c.skipped, value: c.value, unit: c.unit ?? '',
      })),
      {
        id: 'skeletonStructure', name: 'Cau truc skeleton (trung ten/parent/length)',
        severity: skelCheck.ok ? 'pass' : 'fail', score: skelCheck.ok ? 100 : 0,
        skipped: false, value: skelCheck.ok ? 0 : skelCheck.errors.length,
        unit: 'errors', errors: skelCheck.errors,
      },
    ];
    const failed = (r91.failed ?? 0) + (skelCheck.ok ? 0 : 1);
    const passed = (r91.passed ?? 0) + (skelCheck.ok ? 1 : 0);
    const out = rigCopy(rig);
    out.skeleton = skel;
    const details = {
      passed, warned: r91.warned ?? 0, failed, skipped: r91.skipped ?? 0,
      totalScore: r91.totalScore ?? null, grade: r91.grade ?? '?',
      skeletonErrors: skelCheck.errors, table,
      note: (r91.skipped ?? 0) > 0
        ? `${r91.skipped} muc 90-91 skipped (thieu mesh/pose de do) — chi muc cau truc la ket luan chac; nap rig.mesh + poses de chay du`
        : 'chay du 12 muc 90-91 + 1 muc cau truc',
    };
    return item(failed === 0 ? 'pass' : 'fail', passed, 'checks', details,
      { rig: out, before: null, after: { passed, warned: details.warned, failed, skipped: details.skipped } });
  } catch (e) { return configFail(rig, e.message); }
}

// Thu tu cau hinh day du (configureFullRig chay tuan tu, dung o buoc loi).
export const CONFIG_STEPS = Object.freeze([
  ['boneRoll', autoBoneRollSetup], ['deformSetup', autoDeformSetup],
  ['ikSetup', autoIKSetup], ['fkSetup', autoFKSetup],
  ['ikfkSwitching', autoIKFKSwitching], ['poleVector', autoPoleVector],
  ['controllerShapes', autoControllerShapes], ['controllerColors', autoControllerColors],
  ['controllerLayers', autoControllerLayers], ['constraints', autoConstraints],
  ['driverSetup', autoDriverSetup], ['rigValidation', autoRigValidation],
]);

/**
 * configureFullRig(rig) => {status, steps, rig, stoppedAt, value, unit, details}
 * Chay tuan tu 12 buoc; buoc nao fail thi DUNG NGAY, tra ro buoc loi +
 * rig o trang thai buoc cuoi cung pass. Thanh cong het: status 'pass'.
 */
export function configureFullRig(rig) {
  let cur = rigCopy(rig);
  const steps = [];
  for (const [name, fn] of CONFIG_STEPS) {
    let r;
    try { r = fn(cur); } catch (e) {
      r = item('fail', 0, '', { error: e.message }, { rig: cur, before: null, after: null });
    }
    steps.push({ step: name, status: r.status, value: r.value, unit: r.unit, details: r.details });
    if (r.status !== 'pass') {
      return item('fail', steps.filter((s) => s.status === 'pass').length, 'steps',
        { validation: null },
        { steps, rig: cur, stoppedAt: name });
    }
    cur = r.rig;
  }
  const validation = steps[steps.length - 1].details;
  return item('pass', steps.length, 'steps', { validation },
    { steps, rig: cur, stoppedAt: null });
}

// ===========================================================================
// NUT TONG: runFullAutoRig
// ===========================================================================

/**
 * runFullAutoRig(mesh, opts={}) => tom tat 3 giai doan.
 * Detection -> Skeleton -> Configuration, 1 bam. Dung o giai doan loi dau
 * tien va tra ro stage/failedStep. Thanh cong: {status:'pass', detection,
 * skeleton, configuration, totalBones, jointsFound, validation}.
 * opts truyen xuong generateFullSkeleton ({includeWeapon, includeHair}).
 */
export function runFullAutoRig(mesh, opts = {}) {
  let detection;
  try {
    detection = detectAllCharacter(mesh);
  } catch (e) {
    return item('fail', 0, 'bones', { error: e.message },
      { stage: 'detection', detection: null, skeleton: null, configuration: null,
        totalBones: 0, jointsFound: 0, validation: null });
  }
  if (detection.found === 0) {
    return item('fail', 0, 'bones', { error: 'khong tim thay bo phan nao tren mesh' },
      { stage: 'detection', detection, skeleton: null, configuration: null,
        totalBones: 0, jointsFound: detection.jointsFound, validation: null });
  }
  const skel = generateFullSkeleton(mesh, detection, opts);
  if (skel.status !== 'pass') {
    return item('fail', skel.value, 'bones', { error: skel.details.error || 'generate skeleton that bai' },
      { stage: 'skeleton', detection, skeleton: skel, configuration: null,
        totalBones: skel.totalBones, jointsFound: detection.jointsFound,
        validation: null, failedStep: skel.failedStep });
  }
  const config = configureFullRig({ skeleton: skel.skeleton });
  if (config.status !== 'pass') {
    return item('fail', skel.totalBones, 'bones',
      { error: `configuration dung o buoc ${config.stoppedAt}` },
      { stage: 'configuration', detection, skeleton: skel, configuration: config,
        totalBones: skel.totalBones, jointsFound: detection.jointsFound,
        validation: null, failedStep: config.stoppedAt });
  }
  return item('pass', skel.totalBones, 'bones',
    { stages: ['detection', 'skeleton', 'configuration'] },
    { stage: 'done', detection, skeleton: skel, configuration: config,
      totalBones: skel.totalBones, jointsFound: detection.jointsFound,
      validation: config.details.validation });
}

// Dung lai cho test/UI: danh gia bieu thuc driver blend (module 31).
export { evaluateExpression };
