// 56-facial-measure.js — RIGA 2.2 (nhom D)
// Do bieu cam bang SO tu pose xuong + profile (khong DOM, khong three,
// khong import). Bo sung cho module 32 (chi co blend weights + pose map):
// module nay DO LAI ket qua bang so — blink aperture %, goc mo ham do,
// khoang cach moi m, funnel/roll, luoi — tu rotDeg/pos that trong pose.
//   - Pose map: {boneName: {rotDeg:[rx,ry,rz] (do), pos:[x,y,z]}} nhu
//     module 32; FK lay offset/parent tu profile, chi doc rotDeg tu pose.
//   - Quy uoc module 32 (giu nguyen, khong sua): eyeBlink dat
//     eyelidUpper rotDeg[0] = 35 * amount (0 = mo, 35 = nham kin);
//     jawOpen w -> jaw rotDeg = [-35*w, ...]; lipPucker w ->
//     lipUpper [10*w,0,0], lipLower [-10*w,0,0]; mouthCorner w ->
//     mouthCorner_L rz = +15*w, mouthCorner_R rz = -15*w; browRaise w ->
//     brow rotDeg[0] = -15*w.
// GIOI HAN THAT:
//   - Vi tri nghi cua xuong mat trong module 32 la uoc luong tho
//     (lipLower lech +Z ~0,13 m so voi lipUpper o the nghi) nen khoang
//     cach moi 3D tuyet doi VO NGHIA; lip seal do bang THANH PHAN DOC
//     (vertical gap) so voi the nghi — xem lipSealGap().
//   - Khong co mesh/morph that: moi so do la tu xuong, khong phai bien
//     dang da; weight paint / deformation validation chi kiem goc + ten
//     xuong (nhu module 32), khong kiem weight that.
//   - mapFaceLandmarks chi MAP landmark DA CO (MediaPipe Face Landmarker
//     chay o UI) thanh so do mat — KHONG detect tu camera/video.

const D2R = Math.PI / 180;
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function isVec3(v) { return Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n)); }
function isFiniteNum(v) { return typeof v === 'number' && Number.isFinite(v); }
function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function len(a) { return Math.hypot(a[0], a[1], a[2]); }
function norm(a) { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }

// Goc tai p1 giua p1->p0 va p1->p2 (do, 0..180).
export function jointAngleDeg(p0, p1, p2) {
  if (!isVec3(p0) || !isVec3(p1) || !isVec3(p2)) return NaN;
  const a = norm(sub(p0, p1));
  const b = norm(sub(p2, p1));
  return Math.acos(clamp(dot(a, b), -1, 1)) * 180 / Math.PI;
}

// ---- FK toi gian (giong module 13): pos con = pos cha + R_cha * offset;
// R xuong = R_cha * R_rieng (Euler XYZ). Chi doc rotDeg tu pose. ----
function matMul(A, B) {
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) C[i][j] += A[i][k] * B[k][j];
  return C;
}
function matVec(M, v) {
  return [M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2], M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2], M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2]];
}
function eulerMatXYZ([rx, ry, rz]) {
  const cx = Math.cos(rx * D2R), sx = Math.sin(rx * D2R);
  const cy = Math.cos(ry * D2R), sy = Math.sin(ry * D2R);
  const cz = Math.cos(rz * D2R), sz = Math.sin(rz * D2R);
  const Rx = [[1, 0, 0], [0, cx, -sx], [0, sx, cx]];
  const Ry = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]];
  const Rz = [[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]];
  return matMul(matMul(Rx, Ry), Rz);
}
export function fkWorldPositions(profile, pose) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('fkWorldPositions: can profile co bones[]');
  const byName = new Map(profile.bones.map((b) => [b.name, b]));
  const depth = new Map();
  const getDepth = (b) => {
    if (depth.has(b.name)) return depth.get(b.name);
    depth.set(b.name, 0);
    const d = (!b.parent || !byName.has(b.parent)) ? 0 : getDepth(byName.get(b.parent)) + 1;
    depth.set(b.name, d);
    return d;
  };
  const bones = [...profile.bones].sort((a, b) => getDepth(a) - getDepth(b));
  const world = new Map();
  for (const b of bones) {
    const rot = pose?.[b.name]?.rotDeg;
    const R = eulerMatXYZ(isVec3(rot) ? rot : [0, 0, 0]);
    if (!b.parent || !world.has(b.parent)) {
      world.set(b.name, { pos: isVec3(b.pos) ? [...b.pos] : [0, 0, 0], R });
    } else {
      const p = world.get(b.parent);
      const off = matVec(p.R, isVec3(b.pos) ? b.pos : [0, 0, 0]);
      world.set(b.name, { pos: [p.pos[0] + off[0], p.pos[1] + off[1], p.pos[2] + off[2]], R: matMul(p.R, R) });
    }
  }
  return world;
}
function boneByName(profile, name) {
  return (profile?.bones || []).find((b) => b.name === name) || null;
}
function rotOf(pose, bone) {
  const r = pose?.[bone]?.rotDeg;
  return isVec3(r) ? r : [0, 0, 0];
}

// Ten xuong mat (khop module 32 FACIAL_BONES).
export const FACIAL_BONE_NAMES = [
  'jaw', 'chin', 'cheek_L', 'cheek_R', 'brow_L', 'brow_R', 'nose',
  'lipUpper', 'lipLower', 'mouthCorner_L', 'mouthCorner_R',
  'eye_L', 'eye_R', 'eyelidUpper_L', 'eyelidUpper_R',
  'eyelidLower_L', 'eyelidLower_R', 'ear_L', 'ear_R', 'tongue', 'facialHelper',
];

// ---- 117 Generate Facial Chains -------------------------------------------
// Chuoi dieu khien mat theo vung (khong phai chuoi parent — mat khong co
// chuoi parent dai); moi chuoi co tong do dai do that tu lengthM.
export const FACIAL_CHAINS = {
  jawChain: ['jaw', 'chin', 'tongue'],
  eyeChain_L: ['eye_L', 'eyelidUpper_L', 'eyelidLower_L'],
  eyeChain_R: ['eye_R', 'eyelidUpper_R', 'eyelidLower_R'],
  browChain: ['brow_L', 'brow_R'],
  lipChain: ['lipUpper', 'mouthCorner_L', 'lipLower', 'mouthCorner_R'],
  cheekChain: ['cheek_L', 'cheek_R'],
  noseChain: ['nose'],
};
export function generateFacialChains(profile) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('generateFacialChains: can profile co bones[]');
  const byName = new Map(profile.bones.map((b) => [b.name, b]));
  const chains = [];
  let totalBones = 0;
  const missingBones = [];
  for (const [id, names] of Object.entries(FACIAL_CHAINS)) {
    const present = names.filter((n) => byName.has(n));
    const missing = names.filter((n) => !byName.has(n));
    missingBones.push(...missing);
    const totalLengthM = present.reduce((s, n) => s + (byName.get(n).lengthM || 0), 0);
    totalBones += present.length;
    chains.push({ id, bones: [...names], present, missing, boneCount: present.length, totalLengthM: +totalLengthM.toFixed(4) });
  }
  return { chains, chainCount: chains.length, totalBones, missingBones };
}

// ---- 1944 Facial Rig Tree -------------------------------------------------
export function buildFacialRigTree(profile) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('buildFacialRigTree: can profile co bones[]');
  const facial = new Set(FACIAL_BONE_NAMES);
  const byName = new Map(profile.bones.map((b) => [b.name, b]));
  const childrenOf = new Map();
  for (const b of profile.bones) {
    if (!facial.has(b.name)) continue;
    const parent = facial.has(b.parent) ? b.parent : 'head';
    if (!childrenOf.has(parent)) childrenOf.set(parent, []);
    childrenOf.get(parent).push(b.name);
  }
  const build = (name, depth) => ({
    name, depth,
    children: (childrenOf.get(name) || []).map((c) => build(c, depth + 1)),
  });
  const tree = build('head', 0);
  let nodeCount = 0; let maxDepth = 0; let leafCount = 0;
  const walk = (n) => {
    nodeCount += 1;
    maxDepth = Math.max(maxDepth, n.depth);
    if (!n.children.length) leafCount += 1;
    for (const c of n.children) walk(c);
  };
  walk(tree);
  return { tree, nodeCount, maxDepth, leafCount, facialBoneCount: [...facial].filter((n) => byName.has(n)).length };
}

// ---- 1956 Facial Workspace ------------------------------------------------
export const FACIAL_REGIONS = {
  brow: ['brow_L', 'brow_R'],
  eye: ['eye_L', 'eye_R', 'eyelidUpper_L', 'eyelidUpper_R', 'eyelidLower_L', 'eyelidLower_R'],
  nose: ['nose'],
  cheek: ['cheek_L', 'cheek_R'],
  mouth: ['lipUpper', 'lipLower', 'mouthCorner_L', 'mouthCorner_R'],
  jaw: ['jaw', 'chin', 'tongue'],
  ear: ['ear_L', 'ear_R'],
  helper: ['facialHelper'],
};
export function facialWorkspace(profile) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('facialWorkspace: can profile co bones[]');
  const names = new Set(profile.bones.map((b) => b.name));
  const regions = {};
  let totalBones = 0;
  const missing = [];
  for (const [region, bones] of Object.entries(FACIAL_REGIONS)) {
    const present = bones.filter((n) => names.has(n));
    const miss = bones.filter((n) => !names.has(n));
    missing.push(...miss);
    totalBones += present.length;
    regions[region] = { bones: [...bones], present, missing: miss, boneCount: present.length };
  }
  return { regions, regionCount: Object.keys(regions).length, totalBones, missing };
}

// ---- 1065 Blink Automation (do) -------------------------------------------
// eyelidUpper rotDeg[0]: 0 = mo hoan toan, 35 = nham kin (module 32).
export const LID_CLOSED_ROT_DEG = 35;
export function blinkAperture(pose, profile, side = 'L') {
  const upper = boneByName(profile, `eyelidUpper_${side}`);
  const lower = boneByName(profile, `eyelidLower_${side}`);
  if (!upper || !lower) throw new Error(`blinkAperture: profile thieu eyelidUpper_${side}/eyelidLower_${side}`);
  const lidRotDeg = rotOf(pose, `eyelidUpper_${side}`)[0];
  const aperturePct = +((1 - clamp(lidRotDeg, 0, LID_CLOSED_ROT_DEG) / LID_CLOSED_ROT_DEG) * 100).toFixed(2);
  const restGapM = Math.abs(upper.pos[1] - lower.pos[1]);
  const gapM = +(restGapM * aperturePct / 100).toFixed(5);
  const state = aperturePct < 10 ? 'closed' : aperturePct < 70 ? 'half' : 'open';
  return { side, aperturePct, gapM, restGapM: +restGapM.toFixed(5), lidRotDeg: +lidRotDeg.toFixed(2), state };
}
export function blinkSymmetry(pose, profile) {
  const l = blinkAperture(pose, profile, 'L');
  const r = blinkAperture(pose, profile, 'R');
  return { apertureL: l.aperturePct, apertureR: r.aperturePct, diffPct: +Math.abs(l.aperturePct - r.aperturePct).toFixed(2), symmetric: Math.abs(l.aperturePct - r.aperturePct) <= 5 };
}

// ---- Ham + moi ------------------------------------------------------------
export const JAW_MAX_OPEN_DEG = 35; // module 32: jawOpen 1.0 -> jaw rx = -35
export function jawOpenAngle(pose) {
  const r = rotOf(pose, 'jaw');
  const jawOpenDeg = +clamp(-r[0], 0, 40).toFixed(2);
  const jawOpen01 = +(jawOpenDeg / JAW_MAX_OPEN_DEG).toFixed(3);
  return { jawOpenDeg, jawOpen01, jawSideDeg: +r[1].toFixed(2), jawRotDeg: [...r] };
}
// 1050 Lip Seal — do bang khoang doc (xem gioi han o header).
export const LIP_SEAL_MAX_GAP_M = 0.003;
export function lipSealGap(pose, profile) {
  if (!boneByName(profile, 'lipUpper') || !boneByName(profile, 'lipLower')) {
    throw new Error('lipSealGap: profile thieu lipUpper/lipLower');
  }
  const w = fkWorldPositions(profile, pose);
  const up = w.get('lipUpper').pos;
  const low = w.get('lipLower').pos;
  const gapM = +dist(up, low).toFixed(5);
  const verticalGapM = +Math.abs(low[1] - up[1]).toFixed(5);
  // Khoang doc o the nghi (pose 0): dung FK voi pose rong de lay rest.
  const wRest = fkWorldPositions(profile, {});
  const restVerticalGapM = +Math.abs(wRest.get('lipLower').pos[1] - wRest.get('lipUpper').pos[1]).toFixed(5);
  const deltaM = +(verticalGapM - restVerticalGapM).toFixed(5);
  const sealed = deltaM <= LIP_SEAL_MAX_GAP_M;
  return { gapM, verticalGapM, restVerticalGapM, deltaM, sealed, lipUpperWorld: up.map((v) => +v.toFixed(4)), lipLowerWorld: low.map((v) => +v.toFixed(4)) };
}
// 1045 Lip Funnel — lipPucker: lipUpper rx = +10w, lipLower rx = -10w.
export function lipFunnel(pose) {
  const upRx = rotOf(pose, 'lipUpper')[0];
  const lowRx = rotOf(pose, 'lipLower')[0];
  const funnel01 = +clamp((upRx - lowRx) / 20, 0, 1).toFixed(3);
  return { funnel01, lipUpperRxDeg: +upRx.toFixed(2), lipLowerRxDeg: +lowRx.toFixed(2) };
}
// 1048 Lip Roll — mouthCorner rz: L +15w, R -15w.
export function lipRoll(pose) {
  const l = rotOf(pose, 'mouthCorner_L')[2];
  const r = rotOf(pose, 'mouthCorner_R')[2];
  const rollDeg = +((l - r) / 2).toFixed(2);
  return { rollDeg, cornerLDeg: +l.toFixed(2), cornerRDeg: +r.toFixed(2) };
}
export function tongueMeasure(pose, profile) {
  const bone = boneByName(profile, 'tongue');
  if (!bone) throw new Error('tongueMeasure: profile thieu tongue');
  const r = rotOf(pose, 'tongue');
  const lengthM = bone.lengthM || 0;
  return {
    pitchDeg: +r[0].toFixed(2), yawDeg: +r[1].toFixed(2),
    lengthM, tipRaiseM: +(lengthM * Math.sin(r[0] * D2R)).toFixed(5),
  };
}
export function browMeasure(pose) {
  const l = rotOf(pose, 'brow_L')[0];
  const r = rotOf(pose, 'brow_R')[0];
  // browRaise w -> rx = -15w; browLower w -> rx = +12w (module 32).
  const raise01 = +clamp(-((l + r) / 2) / 15, 0, 1).toFixed(3);
  const lower01 = +clamp(((l + r) / 2) / 12, 0, 1).toFixed(3);
  return { browRaise01: raise01, browLower01: lower01, browLDeg: +l.toFixed(2), browRDeg: +r.toFixed(2), asymmetryDeg: +Math.abs(l - r).toFixed(2) };
}

// ---- Do toan bo bieu cam ---------------------------------------------------
export function measureExpression(pose, profile) {
  const blinkL = blinkAperture(pose, profile, 'L');
  const blinkR = blinkAperture(pose, profile, 'R');
  const jaw = jawOpenAngle(pose);
  const lip = lipSealGap(pose, profile);
  const funnel = lipFunnel(pose);
  const roll = lipRoll(pose);
  const tongue = tongueMeasure(pose, profile);
  const brow = browMeasure(pose);
  const mouthCornerDeg = +((rotOf(pose, 'mouthCorner_L')[2] - rotOf(pose, 'mouthCorner_R')[2]) / 2).toFixed(2);
  return {
    blinkL, blinkR,
    blinkSymmetric: blinkSymmetry(pose, profile).symmetric,
    jawOpenDeg: jaw.jawOpenDeg, jawOpen01: jaw.jawOpen01, jawSideDeg: jaw.jawSideDeg,
    lipGapM: lip.verticalGapM, lipGapDeltaM: lip.deltaM, lipSealed: lip.sealed,
    lipFunnel01: funnel.funnel01, lipRollDeg: roll.rollDeg,
    mouthCornerDeg, browRaise01: brow.browRaise01, browLower01: brow.browLower01,
    browAsymmetryDeg: brow.browAsymmetryDeg,
    tonguePitchDeg: tongue.pitchDeg, tongueYawDeg: tongue.yawDeg,
  };
}

// Muc tieu do duoc cua tung bieu cam (de cham diem / phan loai).
export const EXPRESSION_TARGETS = {
  NeutralFace: { jawOpenDeg: 0, aperturePct: 100, lipGapM: 0, funnel01: 0, mouthCornerDeg: 0, browRaise01: 0 },
  Smile: { jawOpenDeg: 3.5, aperturePct: 85, lipGapM: 0.003, funnel01: 0, mouthCornerDeg: 13.5, browRaise01: 0 },
  Laugh: { jawOpenDeg: 28, aperturePct: 60, lipGapM: 0.04, funnel01: 0, mouthCornerDeg: 15, browRaise01: 0 },
  Surprised: { jawOpenDeg: 24.5, aperturePct: 100, lipGapM: 0.035, funnel01: 0, mouthCornerDeg: 0, browRaise01: 0.9 },
  Angry: { jawOpenDeg: 3.5, aperturePct: 75, lipGapM: 0.003, funnel01: 0, mouthCornerDeg: -10.5, browRaise01: 0, browLower01: 0.9 },
  Sad: { jawOpenDeg: 0, aperturePct: 95, lipGapM: 0, funnel01: 0, mouthCornerDeg: -9, browRaise01: 0.4 },
  MouthOpen: { jawOpenDeg: 28, aperturePct: 100, lipGapM: 0.04, funnel01: 0, mouthCornerDeg: 0, browRaise01: 0 },
  LipPucker: { jawOpenDeg: 0, aperturePct: 100, lipGapM: 0, funnel01: 1, mouthCornerDeg: 0, browRaise01: 0 },
};
const EXPRESSION_SCALES = { jawOpenDeg: 35, aperturePct: 100, lipGapM: 0.05, funnel01: 1, mouthCornerDeg: 15, browRaise01: 1, browLower01: 1 };
export function scoreExpression(measured, expressionName) {
  const target = EXPRESSION_TARGETS[expressionName];
  if (!target) throw new Error(`scoreExpression: expression khong co '${expressionName}'`);
  const aperturePct = (measured.blinkL.aperturePct + measured.blinkR.aperturePct) / 2;
  const m = { ...measured, aperturePct };
  let errSum = 0; let n = 0;
  for (const [key, t] of Object.entries(target)) {
    if (!isFiniteNum(m[key])) continue;
    const scale = EXPRESSION_SCALES[key] || 1;
    errSum += Math.min(1, Math.abs(m[key] - t) / scale);
    n += 1;
  }
  if (!n) return { expression: expressionName, score: 0, compared: 0 };
  return { expression: expressionName, score: +(100 * (1 - errSum / n)).toFixed(1), compared: n };
}
export function classifyExpression(pose, profile) {
  const measured = measureExpression(pose, profile);
  const scores = Object.keys(EXPRESSION_TARGETS).map((name) => scoreExpression(measured, name));
  scores.sort((a, b) => b.score - a.score);
  return { measured, best: scores[0], scores };
}

// ---- 1041 Lip Sync Controls (danh sach control + gia tri do duoc) ---------
export function lipSyncControlSet(pose, profile) {
  const jaw = jawOpenAngle(pose);
  const funnel = lipFunnel(pose);
  const roll = lipRoll(pose);
  const lip = lipSealGap(pose, profile);
  const controls = [
    { id: 'jawOpen', bone: 'jaw', axis: 0, minDeg: -35, maxDeg: 0, currentDeg: +rotOf(pose, 'jaw')[0].toFixed(2), current01: jaw.jawOpen01 },
    { id: 'lipPucker', bone: 'lipUpper', axis: 0, minDeg: 0, maxDeg: 10, currentDeg: +rotOf(pose, 'lipUpper')[0].toFixed(2), current01: funnel.funnel01 },
    { id: 'lipRoll', bone: 'mouthCorner_L', axis: 2, minDeg: -15, maxDeg: 15, currentDeg: roll.rollDeg, current01: +clamp((roll.rollDeg + 15) / 30, 0, 1).toFixed(3) },
    { id: 'lipSeal', bone: 'lipLower', axis: 1, minDeg: 0, maxDeg: 0.05, currentM: lip.verticalGapM, sealed: lip.sealed },
  ];
  return { controls, controlCount: controls.length };
}

// ---- 1069 Facial Weight Paint (du lieu goi y) ------------------------------
export function facialWeightPaintReport(profile, pose = {}) {
  const bones = FACIAL_BONE_NAMES.filter((n) => boneByName(profile, n));
  const weights = {};
  const overLimit = [];
  for (const n of bones) {
    const r = rotOf(pose, n);
    const mag = Math.hypot(r[0], r[1], r[2]);
    weights[n] = 1;
    if (mag > 120) overLimit.push({ bone: n, angleDeg: +mag.toFixed(2), limit: 120 });
  }
  return { bones, weights, boneCount: bones.length, overLimit, note: 'du lieu weight goi y — can mesh de paint that (nhu module 32)' };
}

// ---- 1070 Facial Deformation Validation -------------------------------------
export function facialDeformationReport(pose, profile) {
  const violations = [];
  const names = new Set((profile?.bones || []).map((b) => b.name));
  for (const n of FACIAL_BONE_NAMES) if (!names.has(n)) violations.push({ bone: n, kind: 'missing-bone', value: 0, limit: 0 });
  for (const [bone, entry] of Object.entries(pose || {})) {
    if (!FACIAL_BONE_NAMES.includes(bone) || !isVec3(entry.rotDeg)) continue;
    const mag = Math.hypot(...entry.rotDeg);
    if (mag > 120) violations.push({ bone, kind: 'angle-over-120', value: +mag.toFixed(2), limit: 120 });
  }
  const jaw = jawOpenAngle(pose);
  if (jaw.jawOpenDeg > 40) violations.push({ bone: 'jaw', kind: 'jaw-over-open', value: jaw.jawOpenDeg, limit: 40 });
  const blink = blinkSymmetry(pose, profile);
  if (blink.diffPct > 30) violations.push({ bone: 'eyelidUpper_L/R', kind: 'blink-asymmetry', value: blink.diffPct, limit: 30 });
  const maxExcessDeg = violations.reduce((m, v) => (v.kind === 'angle-over-120' || v.kind === 'jaw-over-open' ? Math.max(m, v.value - v.limit) : m), 0);
  return { ok: violations.length === 0, violations, violationCount: violations.length, maxExcessDeg: +maxExcessDeg.toFixed(2), note: 'chi kiem goc + ten xuong — khong co mesh de kiem bien dang that' };
}

// ---- 1354 Facial Retargeting (co dem giu/bo) --------------------------------
const WEIGHT_TO_BONES = {
  jawOpen: ['jaw'], jawSide: ['jaw'], jawForward: ['jaw'],
  browRaise: ['brow_L', 'brow_R'], browLower: ['brow_L', 'brow_R'],
  eyeSquint: ['eyelidUpper_L', 'eyelidUpper_R'], eyeWide: ['eyelidUpper_L', 'eyelidUpper_R'],
  mouthCorner: ['mouthCorner_L', 'mouthCorner_R'],
  lipPucker: ['lipUpper', 'lipLower'], lipStretch: ['lipUpper', 'lipLower'], lipPress: ['lipUpper', 'lipLower'],
  mouthOpen: ['jaw', 'lipLower'], noseWrinkle: ['nose'], cheekRaise: ['cheek_L', 'cheek_R'],
};
export function facialRetargetWeights(sourceWeights, targetProfile) {
  const names = new Set((targetProfile?.bones || []).map((b) => b.name));
  const weights = deepCopy(sourceWeights || {});
  const kept = []; const dropped = [];
  for (const key of Object.keys(weights)) {
    const need = WEIGHT_TO_BONES[key];
    if (!need) { kept.push(key); continue; } // weight la, khong map xuong — giu nguyen
    if (need.some((b) => names.has(b))) kept.push(key);
    else { delete weights[key]; dropped.push(key); }
  }
  return { weights, kept, dropped, keptCount: kept.length, droppedCount: dropped.length };
}

// ---- 1448 Face Tracking (MAP landmark DA CO -> so do) -----------------------
// landmarks: {eyeUpper_L, eyeLower_L, eyeUpper_R, eyeLower_R, brow_L,
//   brow_R, eyeCenter_L, eyeCenter_R, lipUpper, lipLower,
//   mouthCorner_L, mouthCorner_R, chin} — toa do met, DA DETECT duoc
// (vd MediaPipe Face Landmarker o UI). KHONG detect tu camera/video.
// rest: {eyeHeightM, browEyeM, mouthOpenM, mouthWidthM} o the nghi.
export function mapFaceLandmarks(landmarks, rest = {}) {
  if (!landmarks || typeof landmarks !== 'object') throw new Error('mapFaceLandmarks: landmarks phai la object');
  const need = ['eyeUpper_L', 'eyeLower_L', 'eyeUpper_R', 'eyeLower_R', 'brow_L', 'brow_R', 'lipUpper', 'lipLower', 'mouthCorner_L', 'mouthCorner_R'];
  const missing = need.filter((k) => !isVec3(landmarks[k]));
  if (missing.length) throw new Error(`mapFaceLandmarks: thieu landmark ${missing.join(', ')}`);
  const eyeHeightM = rest.eyeHeightM ?? 0.03;
  const browEyeM = rest.browEyeM ?? 0.04;
  const mouthOpenM = rest.mouthOpenM ?? 0.003;
  const mouthWidthM = rest.mouthWidthM ?? 0.08;
  const ap = (up, low) => +clamp(dist(up, low) / eyeHeightM, 0, 1.5) * 100;
  const aperturePctL = +ap(landmarks.eyeUpper_L, landmarks.eyeLower_L).toFixed(1);
  const aperturePctR = +ap(landmarks.eyeUpper_R, landmarks.eyeLower_R).toFixed(1);
  const browEyeL = landmarks.eyeCenter_L && isVec3(landmarks.eyeCenter_L)
    ? dist(landmarks.brow_L, landmarks.eyeCenter_L) : dist(landmarks.brow_L, landmarks.eyeUpper_L);
  const browEyeR = landmarks.eyeCenter_R && isVec3(landmarks.eyeCenter_R)
    ? dist(landmarks.brow_R, landmarks.eyeCenter_R) : dist(landmarks.brow_R, landmarks.eyeUpper_R);
  const browRaise01 = +clamp((((browEyeL + browEyeR) / 2 - browEyeM) / 0.01), 0, 1).toFixed(3);
  const lipGapM = +dist(landmarks.lipUpper, landmarks.lipLower).toFixed(5);
  const jawOpenDeg = +clamp((lipGapM - mouthOpenM) / 0.03, 0, 1) * 35;
  const mouthWidth = +dist(landmarks.mouthCorner_L, landmarks.mouthCorner_R).toFixed(5);
  const smile01 = +clamp((mouthWidth - mouthWidthM) / 0.02, 0, 1).toFixed(3);
  return {
    aperturePctL, aperturePctR,
    blinkSymmetric: Math.abs(aperturePctL - aperturePctR) <= 5,
    browRaise01, lipGapM, jawOpenDeg: +jawOpenDeg.toFixed(2), mouthWidthM: mouthWidth, smile01,
    source: 'landmark-da-co',
    note: 'chi map landmark da detect — detection can MediaPipe Face Landmarker that (chua co o day)',
  };
}
