// 32-facial-hand.js — RIGA 2.1 (nhom C)
// Lam gi: MO RONG profile human bang xuong ngon + mat, thu vien hand pose,
//   facial expressions (blend du lieu), eye rig, mouth/lip + viseme tu text.
//   - extendHandProfile(profile): them thumb/index/middle/ring/pinky, moi
//     ngon 3 dot + tip (tong 5 ngon x 4 = 20 xuong / tay).
//   - extendFacialProfile(profile): them jaw/chin/cheek/brow/nose/lip/eye/
//     eyelid/ear/tongue (21 xuong mat).
//   - Finger: curl/spread/splay/bend/twist/extend/relax/fist/point/pinch/
//     grip/hold, thumb opposition/rotation/spread/curl, dieu khien tung ngon
//     hoac tat ca, copy/mirror pose ngon, finger IK/FK (solver qua tham so),
//     automatic finger curl, object grip matching, two-hand weapon, hand
//     contact/follow, wrist follow, constraint/limit/collision proxy (du lieu),
//     weight paint (goi y module 28 qua tham so — khong import), deformation
//     correction, skinning validation, animation presets, motion retargeting.
//   - Hand pose library 931-950: moi pose la pose map ngon (goc curl/spread
//     tung dot), validate duoc.
//   - Facial 971-1070: skeleton, expressions 991-1020 dang blend {expression,
//     weights}, eye rig 1021-1040, mouth/lip 1041-1055, facial animation
//     1056-1070: pose library/keyframes/blending/mixing/retargeting,
//     audio lip sync (❌ CAN AUDIO BACKEND — chi tra loi ro, khong gia vo),
//     text-to-lip-sync / phoneme / viseme (khung tu text, khong audio),
//     blink/eye-follow automation, emotion presets, symmetry, weight paint
//     va deformation validation (du lieu, khong mesh that).
// Gioi han that:
//   - KHONG DOM, KHONG three, KHONG import. Vi tri ngon/mat uoc luong tu
//     vi tri hand/head trong profile (tay T-pose nam ngang ±X, mat huong +Z);
//     khong do that tren mesh — neu profile khong co hand/head thi throw.
//   - Khong co skin weight / mesh: fingerWeightPaint, handSkinningValidation,
//     facialWeightPaint chi tra DU LIEU kiem tra (bone co trong profile,
//     gioi han goc), khong phai weight that.
//   - Don vi met, do. Khong mutate input: extend* tra profile copy moi,
//     cac ham pose tra pose copy moi.

function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }
function wrapDeg(a) { return ((a + 180) % 360 + 360) % 360 - 180; }
function isVec3(v) { return Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n)); }
function isFiniteNum(v) { return typeof v === 'number' && Number.isFinite(v); }

export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'];
export const FINGER_SEGMENTS = {
  thumb: ['base', 'proximal', 'distal', 'tip'],
  index: ['proximal', 'intermediate', 'distal', 'tip'],
  middle: ['proximal', 'intermediate', 'distal', 'tip'],
  ring: ['proximal', 'intermediate', 'distal', 'tip'],
  pinky: ['proximal', 'intermediate', 'distal', 'tip'],
};
export function fingerBoneName(finger, segment, side) {
  const cap = finger[0].toUpperCase() + finger.slice(1);
  const segCap = segment[0].toUpperCase() + segment.slice(1);
  return `${finger}${segCap}_${side}`.replace(/^thumb/, 'thumb');
}
export function fingerBoneNames(side) {
  const out = [];
  for (const f of FINGERS) for (const s of FINGER_SEGMENTS[f]) out.push(fingerBoneName(f, s, side));
  return out;
}
export function allFingerBoneNames() { return [...fingerBoneNames('L'), ...fingerBoneNames('R')]; }

// ---- Mo rong profile: tay ----
export function extendHandProfile(profile) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('extendHandProfile: can profile co bones[]');
  const out = deepCopy(profile);
  const byName = {};
  for (const b of out.bones) byName[b.name] = b;
  if (!byName.hand_L || !byName.hand_R) throw new Error('extendHandProfile: profile thieu hand_L/hand_R');
  const existing = new Set(out.bones.map((b) => b.name));
  // Do dai dot ngon (m): ngon tay ~0.035/0.025/0.02, thumb ngan hon.
  const segLen = { thumb: [0.03, 0.03, 0.025, 0.02], index: [0.04, 0.03, 0.025, 0.02], middle: [0.045, 0.035, 0.025, 0.02], ring: [0.04, 0.03, 0.025, 0.02], pinky: [0.03, 0.025, 0.02, 0.015] };
  for (const side of ['L', 'R']) {
    const dir = side === 'L' ? -1 : 1; // T-pose: tay trai huong -X, tay phai +X
    const hand = byName[`hand_${side}`];
    const handWorld = hand.pos; // pos trong profile la offset tuong doi; dung lam huong
    for (const finger of FINGERS) {
      const segs = FINGER_SEGMENTS[finger];
      let parent = `hand_${side}`;
      // Offset ngang doc ban tay: thumb lech ve +Z (truoc), cac ngon lech doc Z.
      const zOff = finger === 'thumb' ? 0.05 : finger === 'index' ? 0.04 : finger === 'middle' ? 0.015 : finger === 'ring' ? -0.01 : -0.035;
      const yOff = finger === 'thumb' ? -0.02 : 0;
      for (let i = 0; i < segs.length; i++) {
        const name = fingerBoneName(finger, segs[i], side);
        if (existing.has(name)) continue;
        const isFirst = i === 0;
        const pos = isFirst
          ? [dir * 0.02, yOff, zOff]
          : [dir * segLen[finger][i - 1], 0, 0];
        // Thumb: dot dau lech ca +Z (huong ra truoc ban tay).
        if (finger === 'thumb' && isFirst) pos[2] = 0.05;
        out.bones.push({
          name, parent, pos, rollDeg: 0,
          hingeAxis: 'z', minDeg: finger === 'thumb' ? -30 : 0, maxDeg: 90,
          lengthM: segLen[finger][i], side,
        });
        existing.add(name);
        parent = name;
      }
    }
    void handWorld;
  }
  return out;
}

// ---- Mo rong profile: mat ----
export const FACIAL_BONES = [
  { name: 'jaw', parent: 'head', pos: [0, -0.08, 0.16], hingeAxis: 'x', minDeg: -40, maxDeg: 5, lengthM: 0.16 },
  { name: 'chin', parent: 'jaw', pos: [0, -0.05, 0.02], hingeAxis: null, minDeg: -20, maxDeg: 20, lengthM: 0.05 },
  { name: 'cheek_L', parent: 'head', pos: [-0.06, -0.02, 0.12], hingeAxis: null, minDeg: -20, maxDeg: 20, lengthM: 0.04 },
  { name: 'cheek_R', parent: 'head', pos: [0.06, -0.02, 0.12], hingeAxis: null, minDeg: -20, maxDeg: 20, lengthM: 0.04 },
  { name: 'brow_L', parent: 'head', pos: [-0.05, 0.06, 0.12], hingeAxis: null, minDeg: -20, maxDeg: 20, lengthM: 0.04 },
  { name: 'brow_R', parent: 'head', pos: [0.05, 0.06, 0.12], hingeAxis: null, minDeg: -20, maxDeg: 20, lengthM: 0.04 },
  { name: 'nose', parent: 'head', pos: [0, 0, 0.14], hingeAxis: null, minDeg: -10, maxDeg: 10, lengthM: 0.05 },
  { name: 'lipUpper', parent: 'head', pos: [0, -0.05, 0.13], hingeAxis: null, minDeg: -20, maxDeg: 20, lengthM: 0.03 },
  { name: 'lipLower', parent: 'jaw', pos: [0, 0.03, 0.1], hingeAxis: null, minDeg: -20, maxDeg: 20, lengthM: 0.03 },
  { name: 'mouthCorner_L', parent: 'head', pos: [-0.04, -0.06, 0.12], hingeAxis: null, minDeg: -20, maxDeg: 20, lengthM: 0.02 },
  { name: 'mouthCorner_R', parent: 'head', pos: [0.04, -0.06, 0.12], hingeAxis: null, minDeg: -20, maxDeg: 20, lengthM: 0.02 },
  { name: 'eye_L', parent: 'head', pos: [-0.05, 0.02, 0.12], hingeAxis: null, minDeg: -45, maxDeg: 45, lengthM: 0.03 },
  { name: 'eye_R', parent: 'head', pos: [0.05, 0.02, 0.12], hingeAxis: null, minDeg: -45, maxDeg: 45, lengthM: 0.03 },
  { name: 'eyelidUpper_L', parent: 'head', pos: [-0.05, 0.035, 0.12], hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.02 },
  { name: 'eyelidUpper_R', parent: 'head', pos: [0.05, 0.035, 0.12], hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.02 },
  { name: 'eyelidLower_L', parent: 'head', pos: [-0.05, 0.005, 0.12], hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.02 },
  { name: 'eyelidLower_R', parent: 'head', pos: [0.05, 0.005, 0.12], hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.02 },
  { name: 'ear_L', parent: 'head', pos: [-0.11, 0, 0], hingeAxis: null, minDeg: -10, maxDeg: 10, lengthM: 0.04 },
  { name: 'ear_R', parent: 'head', pos: [0.11, 0, 0], hingeAxis: null, minDeg: -10, maxDeg: 10, lengthM: 0.04 },
  { name: 'tongue', parent: 'jaw', pos: [0, 0.02, 0.08], hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.08 },
  { name: 'facialHelper', parent: 'head', pos: [0, 0, 0], hingeAxis: null, minDeg: 0, maxDeg: 0, lengthM: 0.01 },
];
export function extendFacialProfile(profile) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('extendFacialProfile: can profile co bones[]');
  const out = deepCopy(profile);
  const byName = {};
  for (const b of out.bones) byName[b.name] = b;
  if (!byName.head) throw new Error('extendFacialProfile: profile thieu head');
  const existing = new Set(out.bones.map((b) => b.name));
  for (const fb of FACIAL_BONES) {
    if (existing.has(fb.name)) continue;
    out.bones.push({ ...fb, pos: [...fb.pos], rollDeg: 0, side: fb.name.endsWith('_L') ? 'L' : fb.name.endsWith('_R') ? 'R' : 'C' });
    existing.add(fb.name);
  }
  return out;
}
export function extendHumanProfile(profile) {
  return extendFacialProfile(extendHandProfile(profile));
}
export function validateExtendedProfile(profile) {
  const errors = [];
  if (!profile || !Array.isArray(profile.bones)) return { ok: false, errors: ['profile can co bones[]'] };
  const names = new Set();
  for (const b of profile.bones) {
    if (names.has(b.name)) errors.push(`ten xuong trung: ${b.name}`);
    names.add(b.name);
    if (b.parent && !names.has(b.parent) && !profile.bones.some((x) => x.name === b.parent)) errors.push(`parent thieu: ${b.name} -> ${b.parent}`);
    if (!(b.lengthM > 0)) errors.push(`lengthM <= 0: ${b.name}`);
  }
  return { ok: errors.length === 0, errors };
}

// ---- Hand pose library (931-950) ----
// Moi pose: {finger: {curl (do/dot), spread (do)}}. Curl ap len truc Z
// cua dot ngon (gap theo hinge z); spread ap len truc Y cua dot goc.
export const HAND_POSES = {
  OpenPalm: { thumb: { curl: 5, spread: 15 }, index: { curl: 2, spread: 8 }, middle: { curl: 2, spread: 5 }, ring: { curl: 2, spread: 5 }, pinky: { curl: 2, spread: 8 } },
  ClosedFist: { thumb: { curl: 85, spread: 0 }, index: { curl: 90, spread: 0 }, middle: { curl: 90, spread: 0 }, ring: { curl: 90, spread: 0 }, pinky: { curl: 90, spread: 0 } },
  RelaxedHand: { thumb: { curl: 25, spread: 10 }, index: { curl: 20, spread: 5 }, middle: { curl: 25, spread: 3 }, ring: { curl: 30, spread: 3 }, pinky: { curl: 35, spread: 5 } },
  PointingHand: { thumb: { curl: 70, spread: 0 }, index: { curl: 2, spread: 0 }, middle: { curl: 90, spread: 0 }, ring: { curl: 90, spread: 0 }, pinky: { curl: 90, spread: 0 } },
  VictorySign: { thumb: { curl: 80, spread: 0 }, index: { curl: 2, spread: 10 }, middle: { curl: 2, spread: 10 }, ring: { curl: 90, spread: 0 }, pinky: { curl: 90, spread: 0 } },
  PeaceSign: { thumb: { curl: 80, spread: 0 }, index: { curl: 2, spread: 10 }, middle: { curl: 2, spread: 10 }, ring: { curl: 90, spread: 0 }, pinky: { curl: 90, spread: 0 } },
  ThumbsUp: { thumb: { curl: 5, spread: 25 }, index: { curl: 90, spread: 0 }, middle: { curl: 90, spread: 0 }, ring: { curl: 90, spread: 0 }, pinky: { curl: 90, spread: 0 } },
  ThumbsDown: { thumb: { curl: 5, spread: -25 }, index: { curl: 90, spread: 0 }, middle: { curl: 90, spread: 0 }, ring: { curl: 90, spread: 0 }, pinky: { curl: 90, spread: 0 } },
  WeaponGrip: { thumb: { curl: 60, spread: 0 }, index: { curl: 75, spread: 0 }, middle: { curl: 80, spread: 0 }, ring: { curl: 80, spread: 0 }, pinky: { curl: 75, spread: 0 } },
  SwordGrip: { thumb: { curl: 55, spread: 5 }, index: { curl: 70, spread: 0 }, middle: { curl: 78, spread: 0 }, ring: { curl: 78, spread: 0 }, pinky: { curl: 70, spread: 0 } },
  BowGrip: { thumb: { curl: 40, spread: 10 }, index: { curl: 45, spread: 5 }, middle: { curl: 60, spread: 0 }, ring: { curl: 70, spread: 0 }, pinky: { curl: 70, spread: 0 } },
  StaffGrip: { thumb: { curl: 50, spread: 5 }, index: { curl: 65, spread: 0 }, middle: { curl: 70, spread: 0 }, ring: { curl: 70, spread: 0 }, pinky: { curl: 65, spread: 0 } },
  MagicCast: { thumb: { curl: 30, spread: 20 }, index: { curl: 10, spread: 15 }, middle: { curl: 15, spread: 15 }, ring: { curl: 40, spread: 10 }, pinky: { curl: 50, spread: 15 } },
  MartialArtsHand: { thumb: { curl: 45, spread: 5 }, index: { curl: 30, spread: 5 }, middle: { curl: 35, spread: 5 }, ring: { curl: 40, spread: 5 }, pinky: { curl: 45, spread: 5 } },
  ClawHand: { thumb: { curl: 55, spread: 15 }, index: { curl: 60, spread: 10 }, middle: { curl: 60, spread: 10 }, ring: { curl: 60, spread: 10 }, pinky: { curl: 60, spread: 10 } },
  GrabbingPose: { thumb: { curl: 50, spread: 10 }, index: { curl: 55, spread: 5 }, middle: { curl: 60, spread: 5 }, ring: { curl: 60, spread: 5 }, pinky: { curl: 55, spread: 5 } },
  PinchingPose: { thumb: { curl: 55, spread: 0 }, index: { curl: 50, spread: 0 }, middle: { curl: 85, spread: 0 }, ring: { curl: 85, spread: 0 }, pinky: { curl: 85, spread: 0 } },
  FingerSpreadPose: { thumb: { curl: 5, spread: 25 }, index: { curl: 2, spread: 20 }, middle: { curl: 2, spread: 15 }, ring: { curl: 2, spread: 15 }, pinky: { curl: 2, spread: 20 } },
  HandShakePose: { thumb: { curl: 35, spread: 15 }, index: { curl: 30, spread: 5 }, middle: { curl: 35, spread: 5 }, ring: { curl: 40, spread: 5 }, pinky: { curl: 45, spread: 5 } },
  CustomHandPose: { thumb: { curl: 0, spread: 0 }, index: { curl: 0, spread: 0 }, middle: { curl: 0, spread: 0 }, ring: { curl: 0, spread: 0 }, pinky: { curl: 0, spread: 0 } },
};
export function listHandPoses() { return Object.keys(HAND_POSES); }
export function handPoseDefinition(poseName) {
  if (!HAND_POSES[poseName]) throw new Error(`handPoseDefinition: pose khong co '${poseName}'`);
  return deepCopy(HAND_POSES[poseName]);
}
export function validateHandPose(poseName) {
  const errors = [];
  const def = HAND_POSES[poseName];
  if (!def) return { ok: false, errors: [`pose khong co '${poseName}'`] };
  for (const f of FINGERS) {
    if (!def[f]) errors.push(`thieu ngon ${f}`);
    else {
      if (!isFiniteNum(def[f].curl) || def[f].curl < 0 || def[f].curl > 90) errors.push(`${f}.curl ngoai [0,90]`);
      if (!isFiniteNum(def[f].spread) || def[f].spread < -30 || def[f].spread > 30) errors.push(`${f}.spread ngoai [-30,30]`);
    }
  }
  return { ok: errors.length === 0, errors };
}
// Pose map ngon cho 1 tay: rotDeg [0, spread, curl] ap len tung dot.
export function handPoseMap(poseName, side = 'L', customDef = null) {
  const def = customDef || HAND_POSES[poseName];
  if (!def) throw new Error(`handPoseMap: pose khong co '${poseName}'`);
  const map = {};
  for (const finger of FINGERS) {
    const { curl, spread } = def[finger];
    const segs = FINGER_SEGMENTS[finger];
    for (let i = 0; i < segs.length; i++) {
      const name = fingerBoneName(finger, segs[i], side);
      const segCurl = segs[i] === 'tip' ? 0 : curl * (finger === 'thumb' ? 0.9 : 1);
      const segSpread = i === 0 ? spread : 0;
      map[name] = { rotDeg: [0, segSpread, segCurl], pos: [0, 0, 0] };
    }
  }
  return map;
}
export function applyHandPose(pose, poseName, side = 'L', customDef = null) {
  if (!pose || typeof pose !== 'object') throw new Error('applyHandPose: pose phai la object');
  const map = handPoseMap(poseName, side, customDef);
  const out = deepCopy(pose);
  for (const [name, entry] of Object.entries(map)) {
    out[name] = { rotDeg: [...entry.rotDeg], pos: out[name]?.pos ? [...out[name].pos] : [0, 0, 0] };
  }
  return out;
}
export function mirrorHandPose(pose, fromSide = 'L') {
  const toSide = fromSide === 'L' ? 'R' : 'L';
  const out = deepCopy(pose);
  for (const finger of FINGERS) {
    for (const seg of FINGER_SEGMENTS[finger]) {
      const a = fingerBoneName(finger, seg, fromSide);
      const b = fingerBoneName(finger, seg, toSide);
      if (pose[a]) out[b] = { rotDeg: [...pose[a].rotDeg], pos: out[b]?.pos ? [...out[b].pos] : [0, 0, 0] };
    }
  }
  return out;
}
export function copyFingerPose(pose, fromFinger, toFinger, side = 'L') {
  const out = deepCopy(pose);
  for (const seg of FINGER_SEGMENTS[fromFinger]) {
    const a = fingerBoneName(fromFinger, seg, side);
    const b = fingerBoneName(toFinger, seg, side);
    if (pose[a]) out[b] = deepCopy(pose[a]);
  }
  return out;
}
// ---- Dieu khien ngon ----
export function fingerCurl(pose, side, curlDeg, fingers = null) {
  const out = deepCopy(pose);
  const list = fingers || FINGERS;
  for (const f of list) {
    for (const seg of FINGER_SEGMENTS[f]) {
      const name = fingerBoneName(f, seg, side);
      if (!out[name]) continue;
      const cur = isVec3(out[name].rotDeg) ? [...out[name].rotDeg] : [0, 0, 0];
      cur[2] = seg === 'tip' ? cur[2] : clamp(curlDeg, 0, 90);
      out[name].rotDeg = cur;
    }
  }
  return out;
}
export function fingerSpread(pose, side, spreadDeg, fingers = null) {
  const out = deepCopy(pose);
  const list = fingers || FINGERS;
  for (const f of list) {
    const seg = FINGER_SEGMENTS[f][0];
    const name = fingerBoneName(f, seg, side);
    if (!out[name]) continue;
    const cur = isVec3(out[name].rotDeg) ? [...out[name].rotDeg] : [0, 0, 0];
    cur[1] = clamp(spreadDeg, -30, 30);
    out[name].rotDeg = cur;
  }
  return out;
}
export function fingerSplay(pose, side, splayDeg) { return fingerSpread(pose, side, splayDeg); }
export function fingerBend(pose, side, finger, bendDeg) { return fingerCurl(pose, side, bendDeg, [finger]); }
export function fingerTwist(pose, side, finger, twistDeg) {
  const out = deepCopy(pose);
  for (const seg of FINGER_SEGMENTS[finger]) {
    const name = fingerBoneName(finger, seg, side);
    if (!out[name]) continue;
    const cur = isVec3(out[name].rotDeg) ? [...out[name].rotDeg] : [0, 0, 0];
    cur[0] = clamp(twistDeg, -45, 45);
    out[name].rotDeg = cur;
  }
  return out;
}
export function fingerExtend(pose, side) { return fingerCurl(pose, side, 0); }
export function fingerRelax(pose, side) { return applyHandPose(pose, 'RelaxedHand', side); }
export function fingerFist(pose, side) { return applyHandPose(pose, 'ClosedFist', side); }
export function fingerPoint(pose, side) { return applyHandPose(pose, 'PointingHand', side); }
export function fingerPinch(pose, side) { return applyHandPose(pose, 'PinchingPose', side); }
export function fingerGrip(pose, side) { return applyHandPose(pose, 'WeaponGrip', side); }
export function fingerHold(pose, side) { return applyHandPose(pose, 'GrabbingPose', side); }
export function thumbOpposition(pose, side, amount01) {
  const out = deepCopy(pose);
  const t = clamp(amount01, 0, 1);
  for (const seg of FINGER_SEGMENTS.thumb) {
    const name = fingerBoneName('thumb', seg, side);
    if (!out[name]) continue;
    const cur = isVec3(out[name].rotDeg) ? [...out[name].rotDeg] : [0, 0, 0];
    cur[1] = t * 30; cur[2] = t * 45;
    out[name].rotDeg = cur;
  }
  return out;
}
export function thumbRotation(pose, side, rotDeg) {
  const out = deepCopy(pose);
  const name = fingerBoneName('thumb', 'base', side);
  if (out[name]) { const cur = isVec3(out[name].rotDeg) ? [...out[name].rotDeg] : [0, 0, 0]; cur[0] = clamp(rotDeg, -45, 45); out[name].rotDeg = cur; }
  return out;
}
export function thumbSpread(pose, side, spreadDeg) { return fingerSpread(pose, side, spreadDeg, ['thumb']); }
export function thumbCurl(pose, side, curlDeg) { return fingerCurl(pose, side, curlDeg, ['thumb']); }
export function automaticFingerCurl(pose, side, gripStrength01) {
  const t = clamp(gripStrength01, 0, 1);
  return fingerCurl(pose, side, t * 85);
}
export function objectGripMatching(pose, side, objectDiameterM) {
  // Vat cang nho thi ngon cang cuon: duong kinh 0.02 m -> curl ~85, 0.12 m -> curl ~30.
  if (!isFiniteNum(objectDiameterM) || objectDiameterM <= 0) throw new Error('objectGripMatching: objectDiameterM phai > 0');
  const curl = clamp(95 - objectDiameterM * 500, 25, 90);
  return fingerCurl(pose, side, curl);
}
export function twoHandWeaponSupport(pose, weapon = 'sword') {
  let out = applyHandPose(pose, weapon === 'bow' ? 'BowGrip' : weapon === 'staff' ? 'StaffGrip' : 'SwordGrip', 'L');
  out = applyHandPose(out, weapon === 'bow' ? 'BowGrip' : weapon === 'staff' ? 'StaffGrip' : 'SwordGrip', 'R');
  return out;
}
export function handFollowTarget(pose, side, targetPos) {
  if (!isVec3(targetPos)) throw new Error('handFollowTarget: targetPos phai la [x,y,z]');
  const out = deepCopy(pose);
  const name = `hand_${side}`;
  if (out[name]) out[name].pos = [...targetPos];
  return out;
}
export function wristFollow(pose, side, targetPos) { return handFollowTarget(pose, side, targetPos); }
export function fingerConstraintData(bone, opts = {}) {
  return { bone, minCurlDeg: opts.minCurlDeg ?? 0, maxCurlDeg: opts.maxCurlDeg ?? 90, minSpreadDeg: opts.minSpreadDeg ?? -30, maxSpreadDeg: opts.maxSpreadDeg ?? 30, collisionProxy: opts.collisionProxy || null };
}
export function fingerLimit(pose, side) {
  // Kep goc ngon trong gioi han sinh ly (du lieu tu fingerConstraintData).
  const out = deepCopy(pose);
  for (const name of fingerBoneNames(side)) {
    if (!out[name]) continue;
    const cur = isVec3(out[name].rotDeg) ? [...out[name].rotDeg] : [0, 0, 0];
    cur[2] = clamp(cur[2], 0, 90);
    cur[1] = clamp(cur[1], -30, 30);
    out[name].rotDeg = cur;
  }
  return out;
}
export function fingerCollisionProxyData(side) {
  // Proxy va cham ngon: hinh cau tai dau moi dot (du lieu, khong co mesh that).
  return fingerBoneNames(side).map((name, i) => ({ bone: name, radiusM: 0.012, center: [0, 0, 0], note: 'proxy du lieu — can mesh de kiem va cham that' }));
}
export function fingerWeightPaintData(profile, side, weightFn = null) {
  // GOI Y module 28 qua tham so weightFn(boneName) -> weight; neu khong co
  // thi tra weight mac dinh 1 cho moi xuong ngon. KHONG co mesh that.
  const out = {};
  for (const name of fingerBoneNames(side)) {
    out[name] = weightFn ? weightFn(name) : 1;
  }
  return { side, weights: out, note: 'du lieu weight goi y — can mesh + module 28 de paint that' };
}
export function fingerDeformationCorrection(pose, side) {
  // Sua bien dang: kep curl + lam tron dot tip ve 0 (tip khong gap).
  let out = fingerLimit(pose, side);
  out = deepCopy(out);
  for (const f of FINGERS) {
    const tip = fingerBoneName(f, 'tip', side);
    if (out[tip]) out[tip].rotDeg = [0, 0, 0];
  }
  return out;
}
export function handSkinningValidation(profile, side) {
  const errors = [];
  const names = new Set((profile?.bones || []).map((b) => b.name));
  for (const n of fingerBoneNames(side)) if (!names.has(n)) errors.push(`thieu xuong ngon: ${n}`);
  if (!names.has(`hand_${side}`)) errors.push(`thieu hand_${side}`);
  return { ok: errors.length === 0, errors, note: 'chi kiem ten xuong — khong co mesh/weight that de kiem skinning' };
}
export function handAnimationPresets() { return listHandPoses(); }
export function handMotionRetargeting(sourcePose, sourceSide, targetSide) {
  // Retarget don gian: copy pose ngon tu tay nay sang tay kia (mirror).
  return mirrorHandPose(sourcePose, sourceSide === 'L' ? 'L' : 'R');
}
export function fingerIkFk(pose, side, finger, targetPos, opts = {}) {
  // Finger IK qua solveTwoBone NHAN QUA THAM SO (opts.solveTwoBone).
  if (typeof opts.solveTwoBone !== 'function') throw new Error('fingerIkFk: can opts.solveTwoBone (module 09) — khong import cung');
  const segs = FINGER_SEGMENTS[finger];
  const root = fingerBoneName(finger, segs[0], side);
  const mid = fingerBoneName(finger, segs[1], side);
  const end = fingerBoneName(finger, segs[2], side);
  if (!pose[root] || !pose[mid] || !pose[end]) throw new Error('fingerIkFk: pose thieu xuong ngon');
  const solved = opts.solveTwoBone(pose[root].pos, pose[mid].pos, pose[end].pos, targetPos, opts.polePos || null, opts.lenA || 0.04, opts.lenB || 0.03);
  const out = deepCopy(pose);
  out[end].pos = [...solved.endPos];
  out[mid].pos = [...solved.midPos];
  return { pose: out, solved };
}
export function handContactData(side, surfaceY = 0) {
  return { side, surfaceY, contact: true, note: 'du lieu tiep xuc — can mesh/vat ly de kiem that' };
}

// ---- Facial expressions (991-1020) ----
// Moi expression: weights {jawOpen, browRaise, browLower, cheekRaise,
// mouthCorner, lipPucker, lipStretch, lipPress, mouthOpen, eyeSquint,
// eyeWide, noseWrinkle, jawSide, jawForward} — gia tri 0..1.
export const FACIAL_EXPRESSIONS = {
  Smile: { mouthCorner: 0.9, cheekRaise: 0.7, eyeSquint: 0.3, jawOpen: 0.1 },
  Frown: { mouthCorner: -0.7, browLower: 0.6, lipPress: 0.4 },
  Angry: { browLower: 0.9, lipPress: 0.7, eyeSquint: 0.4, jawOpen: 0.1 },
  Sad: { browRaise: 0.4, browLower: 0.3, mouthCorner: -0.6, lipPress: 0.2 },
  Happy: { mouthCorner: 1, cheekRaise: 0.9, eyeSquint: 0.4, jawOpen: 0.3 },
  Surprised: { browRaise: 0.9, eyeWide: 0.9, jawOpen: 0.7, mouthOpen: 0.6 },
  Fear: { browRaise: 0.8, eyeWide: 0.8, jawOpen: 0.5, mouthCorner: -0.3 },
  Confused: { browRaise: 0.5, browLower: 0.3, mouthCorner: -0.2 },
  Excited: { browRaise: 0.7, eyeWide: 0.6, mouthCorner: 0.9, jawOpen: 0.5 },
  Relaxed: { jawOpen: 0.05, mouthCorner: 0.1 },
  Laugh: { mouthCorner: 1, cheekRaise: 1, jawOpen: 0.8, eyeSquint: 0.7 },
  Cry: { browRaise: 0.6, mouthCorner: -0.8, jawOpen: 0.4, eyeSquint: 0.5 },
  Scared: { browRaise: 0.9, eyeWide: 1, jawOpen: 0.8 },
  Disgust: { noseWrinkle: 0.9, browLower: 0.5, lipPress: 0.5, mouthCorner: -0.4 },
  NeutralFace: {},
  EyeSquint: { eyeSquint: 1 },
  EyeWide: { eyeWide: 1 },
  BrowRaise: { browRaise: 1 },
  BrowLower: { browLower: 1 },
  CheekRaise: { cheekRaise: 1 },
  NoseWrinkle: { noseWrinkle: 1 },
  LipPucker: { lipPucker: 1 },
  LipStretch: { lipStretch: 1 },
  LipPress: { lipPress: 1 },
  MouthOpen: { mouthOpen: 1, jawOpen: 0.8 },
  MouthClose: { mouthOpen: 0, jawOpen: 0 },
  JawOpen: { jawOpen: 1 },
  JawSide: { jawSide: 1 },
  JawForward: { jawForward: 1 },
  JawBackward: { jawForward: -1 },
};
export function listFacialExpressions() { return Object.keys(FACIAL_EXPRESSIONS); }
export function facialExpressionWeights(name) {
  if (!FACIAL_EXPRESSIONS[name]) throw new Error(`facialExpressionWeights: expression khong co '${name}'`);
  return deepCopy(FACIAL_EXPRESSIONS[name]);
}
export function blendExpressions(list) {
  // list: [{name, weight}] hoac [{expression, weight}]; tra weights tong hop (clamp 0..1, tru jawSide/jawForward/mouthCorner cho phep am).
  const out = {};
  for (const item of list || []) {
    const name = item.name || item.expression;
    const w = isFiniteNum(item.weight) ? item.weight : 1;
    const def = FACIAL_EXPRESSIONS[name];
    if (!def) throw new Error(`blendExpressions: expression khong co '${name}'`);
    for (const [k, v] of Object.entries(def)) {
      out[k] = (out[k] || 0) + v * w;
    }
  }
  for (const k of Object.keys(out)) {
    out[k] = k === 'jawSide' || k === 'jawForward' || k === 'mouthCorner' ? clamp(out[k], -1, 1) : clamp(out[k], 0, 1);
  }
  return out;
}
export function mixExpressions(a, b, t) {
  return blendExpressions([{ name: a, weight: 1 - t }, { name: b, weight: t }]);
}
export function applyFacialWeights(pose, weights) {
  // Map weights -> rotDeg cac xuong mat (du lieu, khong morph that).
  const out = deepCopy(pose);
  const set = (bone, rot) => { if (out[bone]) out[bone].rotDeg = rot; };
  const w = weights || {};
  if (w.jawOpen !== undefined) set('jaw', [clamp(w.jawOpen, 0, 1) * -35, (w.jawSide || 0) * 10, 0]);
  if (w.jawForward !== undefined && out.jaw) { const cur = [...out.jaw.rotDeg]; cur[1] = (w.jawForward || 0) * 10; out.jaw.rotDeg = cur; }
  if (w.browRaise !== undefined) { set('brow_L', [-(w.browRaise || 0) * 15, 0, 0]); set('brow_R', [-(w.browRaise || 0) * 15, 0, 0]); }
  if (w.browLower !== undefined) { set('brow_L', [(w.browLower || 0) * 12, 0, 0]); set('brow_R', [(w.browLower || 0) * 12, 0, 0]); }
  if (w.eyeSquint !== undefined) { set('eyelidUpper_L', [(w.eyeSquint || 0) * 20, 0, 0]); set('eyelidUpper_R', [(w.eyeSquint || 0) * 20, 0, 0]); }
  if (w.eyeWide !== undefined) { set('eyelidUpper_L', [-(w.eyeWide || 0) * 20, 0, 0]); set('eyelidUpper_R', [-(w.eyeWide || 0) * 20, 0, 0]); }
  if (w.mouthCorner !== undefined) {
    set('mouthCorner_L', [0, 0, (w.mouthCorner || 0) * 15]);
    set('mouthCorner_R', [0, 0, -(w.mouthCorner || 0) * 15]);
  }
  if (w.lipPucker !== undefined) { set('lipUpper', [(w.lipPucker || 0) * 10, 0, 0]); set('lipLower', [-(w.lipPucker || 0) * 10, 0, 0]); }
  return out;
}
export function facialSymmetry(weights) {
  // Doi xung: cac weight le (jawSide, mouthCorner) ve 0 — tra ban copy.
  const out = deepCopy(weights || {});
  out.jawSide = 0;
  return out;
}
export function facialPoseLibrary() { return listFacialExpressions(); }
export function emotionPresets() {
  return ['Happy', 'Sad', 'Angry', 'Surprised', 'Fear', 'Disgust', 'NeutralFace', 'Excited', 'Relaxed'];
}

// ---- Eye rig (1021-1040) ----
export function eyeAim(pose, side, targetPos) {
  if (!isVec3(targetPos)) throw new Error('eyeAim: targetPos phai la [x,y,z]');
  const out = deepCopy(pose);
  const name = `eye_${side}`;
  if (!out[name]) return out;
  const from = out[name].pos || [0, 0, 0];
  const d = [targetPos[0] - from[0], targetPos[1] - from[1], targetPos[2] - from[2]];
  const yaw = Math.atan2(d[0], d[2]) * 180 / Math.PI;
  const pitch = Math.atan2(d[1], Math.hypot(d[0], d[2])) * 180 / Math.PI;
  out[name].rotDeg = [clamp(-pitch, -45, 45), clamp(yaw, -45, 45), 0];
  return out;
}
export function eyeLookAt(pose, targetPos) {
  let out = eyeAim(pose, 'L', targetPos);
  out = eyeAim(out, 'R', targetPos);
  return out;
}
export function eyeBlink(pose, amount01, side = null) {
  const out = deepCopy(pose);
  const t = clamp(amount01, 0, 1);
  const sides = side ? [side] : ['L', 'R'];
  for (const s of sides) {
    const name = `eyelidUpper_${s}`;
    if (out[name]) out[name].rotDeg = [t * 35, 0, 0];
  }
  return out;
}
export function eyeBlinkLeft(pose, amount01) { return eyeBlink(pose, amount01, 'L'); }
export function eyeBlinkRight(pose, amount01) { return eyeBlink(pose, amount01, 'R'); }
export function doubleBlink(pose) {
  // 2 lan chop: tra 2 pose (mo -> nham -> mo -> nham -> mo) dang keyframes don gian.
  return [eyeBlink(pose, 0), eyeBlink(pose, 1), eyeBlink(pose, 0), eyeBlink(pose, 1), eyeBlink(pose, 0)];
}
export function eyeSquash(pose, amount01) {
  const out = deepCopy(pose);
  for (const s of ['L', 'R']) {
    if (out[`eye_${s}`]) out[`eye_${s}`].scale = [1 + amount01 * 0.1, 1 - amount01 * 0.2, 1];
  }
  return out;
}
export function eyeStretch(pose, amount01) {
  const out = deepCopy(pose);
  for (const s of ['L', 'R']) {
    if (out[`eye_${s}`]) out[`eye_${s}`].scale = [1 - amount01 * 0.1, 1 + amount01 * 0.2, 1];
  }
  return out;
}
export function eyeFollowAutomation(pose, targetPos, followStrength01 = 1) {
  const aimed = eyeLookAt(pose, targetPos);
  // Tron theo followStrength: lay rot hien tai -> rot aim.
  const out = deepCopy(pose);
  for (const s of ['L', 'R']) {
    const name = `eye_${s}`;
    if (!out[name] || !aimed[name]) continue;
    const cur = isVec3(out[name].rotDeg) ? out[name].rotDeg : [0, 0, 0];
    const goal = aimed[name].rotDeg;
    out[name].rotDeg = [0, 1, 2].map((i) => cur[i] + (goal[i] - cur[i]) * clamp(followStrength01, 0, 1));
  }
  return out;
}
export function blinkAutomation(frames, blinkFrames = [10, 11, 12]) {
  // Tra danh sach frame can chop (du lieu lich chop, khong tu chay).
  return { totalFrames: frames, blinkFrames: [...blinkFrames], note: 'lich chop tu dong — UI tu ap eyeBlink theo frame' };
}
export function eyeDilation(pose, amount01) {
  const out = deepCopy(pose);
  for (const s of ['L', 'R']) {
    if (out[`eye_${s}`]) { out[`eye_${s}`].custom = { ...(out[`eye_${s}`].custom || {}), pupilDilation: clamp(amount01, 0, 1) }; }
  }
  return out;
}
export function eyelidFollow(pose, eyePitchDeg) {
  const out = deepCopy(pose);
  for (const s of ['L', 'R']) {
    const name = `eyelidUpper_${s}`;
    if (out[name]) out[name].rotDeg = [clamp(eyePitchDeg * 0.3, -15, 15), 0, 0];
  }
  return out;
}

// ---- Mouth / lip / viseme (1041-1055, 1062-1064) ----
export const VISEMES = {
  A: { jawOpen: 0.8, mouthOpen: 0.9, lipStretch: 0.2 },
  E: { jawOpen: 0.5, mouthOpen: 0.6, lipStretch: 0.6 },
  I: { jawOpen: 0.3, mouthOpen: 0.4, lipStretch: 0.8 },
  O: { jawOpen: 0.6, mouthOpen: 0.7, lipPucker: 0.8 },
  U: { jawOpen: 0.4, mouthOpen: 0.5, lipPucker: 1 },
  M: { lipPress: 1, jawOpen: 0, mouthOpen: 0 },
  B: { lipPress: 0.9, jawOpen: 0.1, mouthOpen: 0.1 },
  P: { lipPress: 0.9, jawOpen: 0.1, mouthOpen: 0.1 },
  F: { lipPress: 0.4, jawOpen: 0.2, mouthOpen: 0.3 },
  V: { lipPress: 0.4, jawOpen: 0.2, mouthOpen: 0.3 },
  S: { jawOpen: 0.2, mouthOpen: 0.3, lipStretch: 0.3 },
  T: { jawOpen: 0.3, mouthOpen: 0.4 },
  L: { jawOpen: 0.3, mouthOpen: 0.4 },
  SIL: {},
};
export function listVisemes() { return Object.keys(VISEMES); }
export function visemeWeights(viseme) {
  if (!VISEMES[viseme]) throw new Error(`visemeWeights: viseme khong co '${viseme}'`);
  return deepCopy(VISEMES[viseme]);
}
// Text -> viseme theo chu cai (khung don gian, khong phan tich am that).
const LETTER_TO_VISEME = {
  a: 'A', e: 'E', i: 'I', o: 'O', u: 'U', y: 'I',
  m: 'M', b: 'B', p: 'P', f: 'F', v: 'V', s: 'S', t: 'T', l: 'L',
};
export function textToVisemes(text, frameDuration = 3) {
  if (typeof text !== 'string') throw new Error('textToVisemes: text phai la chuoi');
  const out = [];
  let frame = 0;
  for (const ch of text.toLowerCase()) {
    if (ch === ' ') { out.push({ phoneme: ' ', viseme: 'SIL', frame, frames: frameDuration }); frame += frameDuration; continue; }
    const viseme = LETTER_TO_VISEME[ch];
    if (!viseme) continue;
    out.push({ phoneme: ch, viseme, frame, frames: frameDuration });
    frame += frameDuration;
  }
  return out;
}
export function textToLipSync(text, frameDuration = 3) {
  // Khung viseme tu text — KHONG phai audio lip sync that (can audio backend).
  return { source: 'text', visemes: textToVisemes(text, frameDuration), note: 'khung viseme tu text — audio lip sync that can audio backend (chua co)' };
}
export function audioLipSync() {
  return { ok: false, reason: 'audio lip sync CAN audio backend (giai ma am thanh + phan tich phoneme) — chua co; dung textToLipSync de lay khung viseme tu text' };
}
export function phonemeToViseme(phoneme) {
  const key = String(phoneme || '').toLowerCase();
  return LETTER_TO_VISEME[key] || 'SIL';
}
export function lipSyncPose(pose, viseme) {
  return applyFacialWeights(pose, visemeWeights(viseme));
}
export function mouthShape(pose, opts = {}) {
  const weights = {
    jawOpen: opts.jawOpen ?? 0,
    mouthOpen: opts.mouthOpen ?? 0,
    lipPucker: opts.lipPucker ?? 0,
    lipStretch: opts.lipStretch ?? 0,
    lipPress: opts.lipPress ?? 0,
  };
  return applyFacialWeights(pose, weights);
}
export function tongueMovement(pose, x = 0, y = 0) {
  const out = deepCopy(pose);
  if (out.tongue) out.tongue.rotDeg = [clamp(y, -30, 30), clamp(x, -30, 30), 0];
  return out;
}
export function teethVisibility(pose, visible) {
  const out = deepCopy(pose);
  if (out.jaw) out.jaw.custom = { ...(out.jaw.custom || {}), teethVisible: !!visible };
  return out;
}
export function facialRetargeting(sourceWeights, targetProfile) {
  // Retarget bieu cam: chi giu cac weight ma profile dich co xuong tuong ung.
  const names = new Set((targetProfile?.bones || []).map((b) => b.name));
  const has = (bone) => names.has(bone);
  const out = deepCopy(sourceWeights || {});
  if (!has('jaw')) { delete out.jawOpen; delete out.jawSide; delete out.jawForward; }
  if (!has('brow_L') && !has('brow_R')) { delete out.browRaise; delete out.browLower; }
  if (!has('eyelidUpper_L') && !has('eyelidUpper_R')) { delete out.eyeSquint; delete out.eyeWide; }
  return out;
}
export function facialWeightPaintData(profile) {
  const names = (profile?.bones || []).map((b) => b.name).filter((n) => FACIAL_BONES.some((fb) => fb.name === n));
  return { bones: names, weights: Object.fromEntries(names.map((n) => [n, 1])), note: 'du lieu weight goi y — can mesh de paint that' };
}
export function facialDeformationValidation(pose, profile) {
  const errors = [];
  const names = new Set((profile?.bones || []).map((b) => b.name));
  for (const fb of FACIAL_BONES) if (!names.has(fb.name)) errors.push(`thieu xuong mat: ${fb.name}`);
  for (const [bone, entry] of Object.entries(pose || {})) {
    if (!entry.rotDeg) continue;
    for (const v of entry.rotDeg) if (Math.abs(v) > 120) errors.push(`${bone}: goc xoay vuot 120 do (${v})`);
  }
  return { ok: errors.length === 0, errors, note: 'chi kiem goc + ten xuong — khong co mesh de kiem bien dang that' };
}
export function facialKeyframes(expression, frames = 30) {
  // Keyframes don gian: weight 0 -> 1 -> 0 theo frames (du lieu).
  return { expression, frames, weights: FACIAL_EXPRESSIONS[expression] || {}, keyframes: [{ frame: 0, weight: 0 }, { frame: Math.floor(frames / 2), weight: 1 }, { frame: frames, weight: 0 }] };
}
