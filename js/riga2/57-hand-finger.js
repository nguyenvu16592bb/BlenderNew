// 57-hand-finger.js — RIGA 2.2 (nhom D)
// Rig ngon tay / ban tay bang SO: detect ngon, chuoi 3 xuong, fingertip IK
// (CCD tren truc ban le Z), IK/FK switch, vu khi 2 tay, dat tay (planting),
// map/retarget ngon, sua tiep xuc. Bo sung cho module 32 (chi co pose map
// + fingerIkFk qua solver truyen vao): module nay TU GIAI IK + TU DO FK.
//   - Khong DOM, khong three, khong import. Pose map nhu module 32:
//     {boneName: {rotDeg:[rx,ry,rz] (do), pos:[x,y,z]}}; FK lay offset/
//     parent/limit tu profile, chi doc rotDeg tu pose.
//   - Ten xuong ngon theo module 32: thumbBase_L, indexProximal_L,
//     indexIntermediate_L, indexDistal_L, indexTip_L, ...
//   - Curl = rotDeg[2] (truc Z). sideSign: _L o -X, _R o +X (module 07).
// GIOI HAN THAT:
//   - Module 32 ap cung dau curl (+) cho ca 2 tay: tay L gap xuong (-Y),
//     tay R gap len (+Y) theo dung hinh hoc T-pose cua no. IK o day TON
//     TRONG gioi han min/maxDeg cua profile (khong gia dinh huong giai
//     phau) — muc tieu test cho tay R phai dat phia tren ngon moi toi duoc.
//   - IK ngon CHI giai chuoi ngon (3 khop xoay); IK canh tay (dua ban tay
//     toi muc tieu) thuoc Nhom A (module 44-47) — khong lam lai.
//   - Khong co mesh: collision proxy / weight paint / skinning validation
//     chi la du lieu + kiem ten xuong/goc (nhu module 32).
//   - mapHandLandmarks chi MAP 21 landmark tay DA CO (MediaPipe Hands o
//     UI) thanh goc gap ngon — KHONG detect tu camera/video.

const D2R = Math.PI / 180;
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function isVec3(v) { return Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n)); }
function isFiniteNum(v) { return typeof v === 'number' && Number.isFinite(v); }
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function len(a) { return Math.hypot(a[0], a[1], a[2]); }
function norm(a) { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
function sideSign(side) {
  if (side !== 'L' && side !== 'R') throw new Error(`side phai la 'L' hoac 'R', nhan duoc ${String(side)}`);
  return side === 'L' ? -1 : 1;
}
export function jointAngleDeg(p0, p1, p2) {
  if (!isVec3(p0) || !isVec3(p1) || !isVec3(p2)) return NaN;
  const a = norm(sub(p0, p1));
  const b = norm(sub(p2, p1));
  return Math.acos(clamp(dot(a, b), -1, 1)) * 180 / Math.PI;
}

export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'];
export const FINGER_SEGMENTS = {
  thumb: ['base', 'proximal', 'distal', 'tip'],
  index: ['proximal', 'intermediate', 'distal', 'tip'],
  middle: ['proximal', 'intermediate', 'distal', 'tip'],
  ring: ['proximal', 'intermediate', 'distal', 'tip'],
  pinky: ['proximal', 'intermediate', 'distal', 'tip'],
};
export function fingerBoneName(finger, segment, side) {
  // KHOP module 32: finger viet thuong — 'indexProximal_L', 'thumbBase_L'.
  const segCap = segment[0].toUpperCase() + segment.slice(1);
  return `${finger}${segCap}_${side}`;
}
export function fingerBoneNames(side) {
  const out = [];
  for (const f of FINGERS) for (const s of FINGER_SEGMENTS[f]) out.push(fingerBoneName(f, s, side));
  return out;
}
function boneByName(profile, name) { return (profile?.bones || []).find((b) => b.name === name) || null; }
function rotOf(pose, bone) {
  const r = pose?.[bone]?.rotDeg;
  return isVec3(r) ? [...r] : [0, 0, 0];
}

// ---- FK (giong module 13/56) ----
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
    const R = eulerMatXYZ(rotOf(pose, b.name));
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
// Vi tri DAU ngon (dau xa cua dot tip): pos tip + R_tip * [dir * lengthM, 0, 0].
export function fingertipEndPos(profile, pose, side, finger) {
  const tip = fingerBoneName(finger, 'tip', side);
  const bone = boneByName(profile, tip);
  if (!bone) throw new Error(`fingertipEndPos: profile thieu ${tip}`);
  const w = fkWorldPositions(profile, pose);
  const tw = w.get(tip);
  const dir = sideSign(side);
  const ext = matVec(tw.R, [dir * (bone.lengthM || 0), 0, 0]);
  return [tw.pos[0] + ext[0], tw.pos[1] + ext[1], tw.pos[2] + ext[2]];
}

// ---- 88 Hand Detection -----------------------------------------------------
export function detectHand(profile, side) {
  sideSign(side);
  const handBone = boneByName(profile, `hand_${side}`);
  if (!handBone) return { side, found: false, fingerCount: 0, fingersPresent: [], missing: [`hand_${side}`] };
  const w = fkWorldPositions(profile, {});
  const fingersPresent = [];
  const missing = [];
  for (const f of FINGERS) {
    const present = FINGER_SEGMENTS[f].filter((s) => boneByName(profile, fingerBoneName(f, s, side)));
    if (present.length === FINGER_SEGMENTS[f].length) fingersPresent.push(f);
    else missing.push(...FINGER_SEGMENTS[f].filter((s) => !boneByName(profile, fingerBoneName(f, s, side))).map((s) => fingerBoneName(f, s, side)));
  }
  // Rong ban tay: khoang cach indexProximal <-> pinkyProximal o the nghi.
  const idx = w.get(fingerBoneName('index', 'proximal', side));
  const pky = w.get(fingerBoneName('pinky', 'proximal', side));
  const palmWidthM = idx && pky ? +dist(idx.pos, pky.pos).toFixed(4) : 0;
  return {
    side, found: true, wristBone: handBone.parent || null, handBone: `hand_${side}`,
    handWorldPos: w.get(`hand_${side}`).pos.map((v) => +v.toFixed(4)),
    fingerCount: fingersPresent.length, fingersPresent, missing, palmWidthM,
  };
}

// ---- 89 Finger Detection ---------------------------------------------------
export function detectFingers(profile, side) {
  sideSign(side);
  const fingers = FINGERS.map((f) => {
    const bones = FINGER_SEGMENTS[f].map((s) => {
      const name = fingerBoneName(f, s, side);
      const b = boneByName(profile, name);
      return { name, present: !!b, lengthM: b ? +(b.lengthM || 0).toFixed(4) : 0 };
    });
    const present = bones.filter((b) => b.present);
    return {
      finger: f, bones, presentCount: present.length,
      complete: present.length === FINGER_SEGMENTS[f].length,
      totalLengthM: +present.reduce((s, b) => s + b.lengthM, 0).toFixed(4),
    };
  });
  return {
    side, fingers,
    completeFingers: fingers.filter((f) => f.complete).length,
    totalFingers: FINGERS.length,
    missingBones: fingers.flatMap((f) => f.bones.filter((b) => !b.present).map((b) => b.name)),
  };
}

// ---- Chuoi ngon 3 xuong -----------------------------------------------------
export function fingerChain(profile, side, finger) {
  if (!FINGERS.includes(finger)) throw new Error(`fingerChain: ngon khong co '${finger}'`);
  const names = FINGER_SEGMENTS[finger].map((s) => fingerBoneName(finger, s, side));
  const bones = names.map((n) => boneByName(profile, n));
  if (bones.some((b) => !b)) throw new Error(`fingerChain: profile thieu xuong ngon ${finger}_${side}`);
  const lengths = bones.map((b) => b.lengthM || 0);
  return {
    finger, side, bones: names,
    joints: names.slice(0, 3), // 3 khop xoay: proximal/intermediate/distal (tip khong xoay)
    tipBone: names[3], rootBone: names[0],
    lengths: lengths.map((v) => +v.toFixed(4)),
    totalLengthM: +lengths.reduce((s, v) => s + v, 0).toFixed(4),
  };
}
export function fingerCurlAngles(pose, side, finger) {
  const names = FINGER_SEGMENTS[finger].map((s) => fingerBoneName(finger, s, side));
  const curls = names.slice(0, 3).map((n) => rotOf(pose, n)[2]);
  return { finger, side, curlDeg: curls.map((v) => +v.toFixed(2)), totalCurlDeg: +curls.reduce((s, v) => s + v, 0).toFixed(2) };
}

// ---- 125 Generate Hand Controls / 186 Auto Hand Controls -------------------
export function generateHandControls(profile, side) {
  const det = detectFingers(profile, side);
  const controls = [];
  for (const f of det.fingers) {
    const first = f.bones[0];
    controls.push(
      { id: `${f.finger}Curl_${side}`, finger: f.finger, type: 'curl', bones: f.bones.slice(0, 3).map((b) => b.name), axis: 2, minDeg: 0, maxDeg: 90, present: f.complete },
      { id: `${f.finger}Spread_${side}`, finger: f.finger, type: 'spread', bones: [first.name], axis: 1, minDeg: -30, maxDeg: 30, present: first.present },
      { id: `${f.finger}Twist_${side}`, finger: f.finger, type: 'twist', bones: f.bones.slice(0, 3).map((b) => b.name), axis: 0, minDeg: -45, maxDeg: 45, present: f.complete },
    );
  }
  controls.push(
    { id: `thumbOpposition_${side}`, finger: 'thumb', type: 'opposition', bones: FINGER_SEGMENTS.thumb.map((s) => fingerBoneName('thumb', s, side)), axis: 1, minDeg: 0, maxDeg: 30, present: det.fingers[0].complete },
    { id: `wrist_${side}`, finger: null, type: 'wrist', bones: [`hand_${side}`], axis: 2, minDeg: -70, maxDeg: 70, present: !!boneByName(profile, `hand_${side}`) },
  );
  return { side, controls, controlCount: controls.length, completeFingers: det.completeFingers };
}
export function autoHandControls(profile, side) {
  const gen = generateHandControls(profile, side);
  const det = detectFingers(profile, side);
  const skipped = det.fingers.filter((f) => !f.complete).map((f) => f.finger);
  return {
    ...gen,
    controls: gen.controls.filter((c) => c.present),
    skippedFingers: skipped,
    note: 'chi tao control cho ngon du xuong — ngon thieu xuong bi bo qua, khong gia vo du',
  };
}

// ---- 315 Finger IK / 321 Finger Tip IK -------------------------------------
// CCD tren 3 khop xoay (truc Z cuc bo). Moi vong lap: tu khop xa ve gan,
// xoay khop sao cho dau ngon huong ve target; kep trong [minDeg,maxDeg]
// cua profile. Tra pose moi + so do that (residual, curl tung khop).
export function solveFingertipIK(profile, pose, side, finger, targetPos, opts = {}) {
  if (!isVec3(targetPos)) throw new Error('solveFingertipIK: targetPos phai la [x,y,z]');
  const chain = fingerChain(profile, side, finger);
  const iterations = opts.iterations ?? 40;
  const toleranceM = opts.toleranceM ?? 0.002;
  const maxStepDeg = opts.maxStepDeg ?? 15;
  const out = deepCopy(pose || {});
  for (const n of chain.bones) if (!out[n]) out[n] = { rotDeg: [0, 0, 0], pos: [0, 0, 0] };
  let tipPos = fingertipEndPos(profile, out, side, finger);
  let residualM = dist(tipPos, targetPos);
  let used = 0;
  for (let it = 0; it < iterations && residualM > toleranceM; it++) {
    used = it + 1;
    for (let j = chain.joints.length - 1; j >= 0; j--) {
      const jointName = chain.joints[j];
      const jointBone = boneByName(profile, jointName);
      const w = fkWorldPositions(profile, out);
      const jointPos = w.get(jointName).pos;
      // Truc ban le Z cua khop = R_parent * [0,0,1].
      const parentName = jointBone.parent;
      const axis = parentName && w.get(parentName)
        ? matVec(w.get(parentName).R, [0, 0, 1])
        : [0, 0, 1];
      const toTip = sub(tipPos, jointPos);
      const toTarget = sub(targetPos, jointPos);
      const proj = (v) => {
        const d = dot(v, axis);
        return [v[0] - axis[0] * d, v[1] - axis[1] * d, v[2] - axis[2] * d];
      };
      const a = proj(toTip);
      const b = proj(toTarget);
      if (len(a) < 1e-9 || len(b) < 1e-9) continue;
      const an = norm(a); const bn = norm(b);
      const cosA = clamp(dot(an, bn), -1, 1);
      let deltaDeg = Math.acos(cosA) * 180 / Math.PI;
      const sign = dot(cross(an, bn), axis) >= 0 ? 1 : -1;
      deltaDeg *= sign;
      deltaDeg = clamp(deltaDeg, -maxStepDeg, maxStepDeg);
      if (Math.abs(deltaDeg) < 1e-9) continue;
      const cur = rotOf(out, jointName);
      const lo = isFiniteNum(jointBone.minDeg) ? jointBone.minDeg : 0;
      const hi = isFiniteNum(jointBone.maxDeg) ? jointBone.maxDeg : 90;
      cur[2] = clamp(cur[2] + deltaDeg, lo, hi);
      out[jointName].rotDeg = cur;
      tipPos = fingertipEndPos(profile, out, side, finger);
      residualM = dist(tipPos, targetPos);
      if (residualM <= toleranceM) break;
    }
  }
  const curl = fingerCurlAngles(out, side, finger);
  return {
    finger, side, pose: out, curlDeg: curl.curlDeg, totalCurlDeg: curl.totalCurlDeg,
    tipPos: tipPos.map((v) => +v.toFixed(5)), targetPos: [...targetPos],
    residualM: +residualM.toFixed(5), reached: residualM <= 0.005,
    iterations: used, toleranceM,
  };
}
export function fingertipTarget(finger, side, targetPos) {
  if (!FINGERS.includes(finger)) throw new Error(`fingertipTarget: ngon khong co '${finger}'`);
  if (!isVec3(targetPos)) throw new Error('fingertipTarget: targetPos phai la [x,y,z]');
  return { name: `${finger}TipTarget_${side}`, finger, side, position: [...targetPos], reached: false, residualM: null };
}

// ---- 484 Finger IK/FK ------------------------------------------------------
// Tron goc curl FK -> IK theo t (0 = FK, 1 = IK); do chenh lech lon nhat.
export function fingerIkFkBlend(fkPose, ikPose, t, side, finger) {
  const tt = clamp(t, 0, 1);
  const out = deepCopy(fkPose || {});
  const names = FINGER_SEGMENTS[finger].map((s) => fingerBoneName(finger, s, side));
  let maxDiffDeg = 0;
  const blendedCurl = [];
  for (const n of names.slice(0, 3)) {
    const fk = rotOf(fkPose, n)[2];
    const ik = rotOf(ikPose, n)[2];
    maxDiffDeg = Math.max(maxDiffDeg, Math.abs(ik - fk));
    const v = fk + (ik - fk) * tt;
    blendedCurl.push(+v.toFixed(2));
    if (!out[n]) out[n] = { rotDeg: [0, 0, 0], pos: [0, 0, 0] };
    const cur = rotOf(out, n);
    cur[2] = v;
    out[n].rotDeg = cur;
  }
  return { pose: out, t: tt, finger, side, blendedCurlDeg: blendedCurl, maxDiffDeg: +maxDiffDeg.toFixed(2) };
}

// ---- 381 FK Finger Control --------------------------------------------------
export function fkFingerControl(pose, side, finger, curlDeg, spreadDeg = 0) {
  const out = deepCopy(pose || {});
  const names = FINGER_SEGMENTS[finger].map((s) => fingerBoneName(finger, s, side));
  for (let i = 0; i < names.length - 1; i++) {
    if (!out[names[i]]) out[names[i]] = { rotDeg: [0, 0, 0], pos: [0, 0, 0] };
    const cur = rotOf(out, names[i]);
    cur[2] = clamp(curlDeg, 0, 90);
    if (i === 0) cur[1] = clamp(spreadDeg, -30, 30);
    out[names[i]].rotDeg = cur;
  }
  const applied = fingerCurlAngles(out, side, finger);
  return { pose: out, finger, side, curlDeg: applied.curlDeg, totalCurlDeg: applied.totalCurlDeg };
}

// ---- 329 Two-Handed Weapon IK ----------------------------------------------
// KHONG giai IK canh tay (Nhom A) — chi tinh muc tieu 2 tay giu 1 vat:
// khoang cach tay->chuoi cam, do lech truc tay-tay so voi truc vu khi,
// va pose nam vu khi (curl ~75 do ca 2 tay).
export function twoHandedWeaponIK(pose, profile, weapon, opts = {}) {
  if (!weapon || !isVec3(weapon.gripLPos) || !isVec3(weapon.gripRPos)) {
    throw new Error('twoHandedWeaponIK: weapon can gripLPos/gripRPos [x,y,z]');
  }
  const w = fkWorldPositions(profile, pose || {});
  const handL = w.get('hand_L');
  const handR = w.get('hand_R');
  if (!handL || !handR) throw new Error('twoHandedWeaponIK: profile thieu hand_L/hand_R');
  const travelML = +dist(handL.pos, weapon.gripLPos).toFixed(4);
  const travelMR = +dist(handR.pos, weapon.gripRPos).toFixed(4);
  const gripSpreadM = +dist(weapon.gripLPos, weapon.gripRPos).toFixed(4);
  const handSpreadM = +dist(handL.pos, handR.pos).toFixed(4);
  const handAxis = norm(sub(handR.pos, handL.pos));
  const weaponAxis = norm(sub(weapon.gripRPos, weapon.gripLPos));
  const alignmentDeg = +(Math.acos(clamp(dot(handAxis, weaponAxis), -1, 1)) * 180 / Math.PI).toFixed(2);
  const gripCurl = opts.gripCurlDeg ?? 75;
  let gripPose = deepCopy(pose || {});
  for (const side of ['L', 'R']) {
    for (const f of FINGERS) {
      gripPose = fkFingerControl(gripPose, side, f, gripCurl).pose;
    }
  }
  return {
    targets: { handL: [...weapon.gripLPos], handR: [...weapon.gripRPos] },
    travelML, travelMR, gripSpreadM, handSpreadM,
    alignmentDeg, aligned: alignmentDeg < 10,
    gripCurlDeg: gripCurl, gripPose,
  };
}

// ---- 331 Hand Planting IK ---------------------------------------------------
// Tay cham mat phang y = planeY: do xuyen + vi tri sua (nang tay len mat).
export function handPlanting(pose, profile, side, planeY = 0) {
  const w = fkWorldPositions(profile, pose || {});
  const hand = w.get(`hand_${side}`);
  if (!hand) throw new Error(`handPlanting: profile thieu hand_${side}`);
  let tipMinY = Infinity;
  let tipMinFinger = null;
  for (const f of FINGERS) {
    const tip = fingertipEndPos(profile, pose || {}, side, f);
    if (tip[1] < tipMinY) { tipMinY = tip[1]; tipMinFinger = f; }
  }
  const handY = hand.pos[1];
  const penetrationM = +(Math.max(0, planeY - Math.min(handY, tipMinY))).toFixed(5);
  const contact = Math.min(handY, tipMinY) <= planeY + 0.002;
  const correctedPos = [hand.pos[0], Math.max(handY, planeY), hand.pos[2]].map((v) => +v.toFixed(5));
  return {
    side, planeY, handPos: hand.pos.map((v) => +v.toFixed(5)),
    tipMinY: +tipMinY.toFixed(5), tipMinFinger,
    penetrationM, liftM: penetrationM, contact, correctedPos,
  };
}

// ---- 960 Hand Contact (do) ---------------------------------------------------
export function measureHandContact(pose, profile, side, surfaceY = 0) {
  const plant = handPlanting(pose, profile, side, surfaceY);
  return {
    side, surfaceY, contact: plant.contact,
    lowestTipY: plant.tipMinY, lowestFinger: plant.tipMinFinger,
    gapM: +Math.max(0, plant.tipMinY - surfaceY).toFixed(5),
    penetrationM: plant.penetrationM,
  };
}

// ---- 1334 Hand Contact Correction --------------------------------------------
// Ngon nao cham xuyen mat phang thi giam curl tung buoc cho toi khi dau
// ngon het xuyen (hoac curl ve 0); do truoc/sau tung ngon.
export function handContactCorrection(pose, profile, side, planeY = 0) {
  let working = deepCopy(pose || {});
  const corrections = [];
  for (const f of FINGERS) {
    const before = fingertipEndPos(profile, working, side, f);
    const curlBefore = fingerCurlAngles(working, side, f).totalCurlDeg;
    let curl = curlBefore;
    let tipY = before[1];
    let steps = 0;
    // Tip Y khong don dieu theo curl (gap sau ~100° tong thi dau ngon
    // vong len lai) nen phai giam den khi het xuyen hoac curl ve 0.
    while (tipY < planeY && curl > 0 && steps < 40) {
      curl = Math.max(0, curl - 10);
      // Giam deu ca 3 khop theo ti le curl moi / curl cu.
      const per = curl / 3;
      const res = fkFingerControl(working, side, f, per);
      working = res.pose;
      tipY = fingertipEndPos(profile, working, side, f)[1];
      steps += 1;
    }
    const after = fingertipEndPos(profile, working, side, f);
    corrections.push({
      finger: f, curlBeforeDeg: +curlBefore.toFixed(2), curlAfterDeg: +fingerCurlAngles(working, side, f).totalCurlDeg.toFixed(2),
      tipYBeforeM: +before[1].toFixed(5), tipYAfterM: +after[1].toFixed(5),
      corrected: before[1] < planeY, steps,
    });
  }
  const residual = corrections.reduce((m, c) => Math.max(m, Math.max(0, planeY - c.tipYAfterM)), 0);
  return { pose: working, side, planeY, corrections, residualPenetrationM: +residual.toFixed(5), correctedCount: corrections.filter((c) => c.corrected).length };
}

// ---- 1383 Finger Mapping / 1355 Finger Retargeting ---------------------------
const FINGER_ALIASES = {
  thumb: ['thumb', 'Thumb'],
  index: ['index', 'Index', 'IndexFinger'],
  middle: ['middle', 'Middle', 'MiddleFinger'],
  ring: ['ring', 'Ring', 'RingFinger'],
  pinky: ['pinky', 'Pinky', 'Little', 'LittleFinger'],
};
const SEGMENT_INDEX = {
  thumb: { base: 1, proximal: 2, distal: 3, tip: 3 }, // Mixamo thumb: 3 xuong
  index: { proximal: 1, intermediate: 2, distal: 3, tip: 3 },
  middle: { proximal: 1, intermediate: 2, distal: 3, tip: 3 },
  ring: { proximal: 1, intermediate: 2, distal: 3, tip: 3 },
  pinky: { proximal: 1, intermediate: 2, distal: 3, tip: 3 },
};
function aliasNamesFor(finger, segment, side) {
  const out = [];
  const segCap = segment[0].toUpperCase() + segment.slice(1);
  const cap = finger[0].toUpperCase() + finger.slice(1);
  const segIdx = SEGMENT_INDEX[finger][segment];
  // Canonical module 32: indexProximal_L
  out.push(`${finger}${segCap}_${side}`);
  out.push(`${cap}${segCap}_${side}`);
  // Mixamo: LeftHandIndex1 / RightHandThumb2 (+ prefix mixamorig:)
  const sideWord = side === 'L' ? 'LeftHand' : 'RightHand';
  for (const alias of FINGER_ALIASES[finger]) {
    out.push(`${sideWord}${alias}${segIdx}`);
    out.push(`mixamorig:${sideWord}${alias}${segIdx}`);
  }
  // Underscore-number: index_01_L, IndexFinger1_L
  out.push(`${finger}_0${segIdx}_${side}`);
  out.push(`${cap}Finger${segIdx}_${side}`);
  return out;
}
export function fingerMapping(sourceNames, targetNames, side) {
  sideSign(side);
  const src = Array.isArray(sourceNames) ? sourceNames : [];
  const tgt = Array.isArray(targetNames) ? targetNames : [];
  const mapped = [];
  const unmappedCanonical = [];
  for (const f of FINGERS) {
    for (const s of FINGER_SEGMENTS[f]) {
      const canonical = fingerBoneName(f, s, side);
      const aliases = aliasNamesFor(f, s, side);
      const source = aliases.find((a) => src.includes(a)) || (src.includes(canonical) ? canonical : null);
      const target = aliases.find((a) => tgt.includes(a)) || (tgt.includes(canonical) ? canonical : null);
      if (source && target) mapped.push({ canonical, finger: f, segment: s, source, target });
      else unmappedCanonical.push({ canonical, finger: f, segment: s, hasSource: !!source, hasTarget: !!target });
    }
  }
  const mappedSource = new Set(mapped.map((m) => m.source));
  const unmappedSource = src.filter((n) => !mappedSource.has(n));
  return {
    side, mapped, unmappedCanonical,
    mappedCount: mapped.length, totalCount: FINGERS.length * 4,
    ratio: +(mapped.length / (FINGERS.length * 4)).toFixed(3),
    unmappedSource,
  };
}
export function retargetFingerPose(sourcePose, mapping) {
  if (!mapping || !Array.isArray(mapping.mapped)) throw new Error('retargetFingerPose: can mapping tu fingerMapping()');
  const out = {};
  let transferred = 0;
  let maxDiffDeg = 0;
  for (const m of mapping.mapped) {
    const src = sourcePose?.[m.source];
    if (!src) continue;
    out[m.target] = deepCopy(src);
    transferred += 1;
    if (isVec3(src.rotDeg)) maxDiffDeg = Math.max(maxDiffDeg, 0); // copy y het -> lech 0
  }
  return { pose: out, transferredCount: transferred, mappedCount: mapping.mappedCount, maxDiffDeg };
}

// ---- 907 Finger Nail Controls ------------------------------------------------
export function fingerNailControls(profile, pose, side) {
  const w = fkWorldPositions(profile, pose || {});
  const nails = [];
  for (const f of FINGERS) {
    const tipName = fingerBoneName(f, 'tip', side);
    const tw = w.get(tipName);
    if (!tw) continue;
    const tipEnd = fingertipEndPos(profile, pose || {}, side, f);
    // Mong nam tren dot distal, lech ve phia mu tay (+Y cuc bo cua tip).
    const nailOffset = matVec(tw.R, [0, 0.008, 0]);
    nails.push({
      finger: f, bone: tipName,
      nailPos: [tipEnd[0] + nailOffset[0], tipEnd[1] + nailOffset[1], tipEnd[2] + nailOffset[2]].map((v) => +v.toFixed(5)),
      tipPos: tipEnd.map((v) => +v.toFixed(5)),
      nailRotDeg: rotOf(pose, tipName),
    });
  }
  return { side, nails, nailCount: nails.length };
}

// ---- 908 Finger Pad Deformation ----------------------------------------------
export function fingerPadDeformation(pose, side, finger) {
  const curl = fingerCurlAngles(pose, side, finger);
  const names = FINGER_SEGMENTS[finger].map((s) => fingerBoneName(finger, s, side));
  const segments = names.slice(0, 3).map((n, i) => {
    const c = curl.curlDeg[i];
    return {
      bone: n, curlDeg: c,
      compression01: +(c / 90 * 0.3).toFixed(3), // dem ngon cang cuon cang dep (toi da 30%)
      padBulgeM: +(c / 90 * 0.004).toFixed(5),
    };
  });
  return { finger, side, totalCurlDeg: curl.totalCurlDeg, segments };
}

// ---- 909 Finger Twist Bones ---------------------------------------------------
export function fingerTwistBones(pose, side, finger, twistDeg) {
  if (!isFiniteNum(twistDeg)) throw new Error('fingerTwistBones: twistDeg phai la so');
  const out = deepCopy(pose || {});
  const names = FINGER_SEGMENTS[finger].map((s) => fingerBoneName(finger, s, side));
  const perSegmentDeg = +clamp(twistDeg, -45, 45) / 3;
  for (const n of names.slice(0, 3)) {
    if (!out[n]) out[n] = { rotDeg: [0, 0, 0], pos: [0, 0, 0] };
    const cur = rotOf(out, n);
    cur[0] = +perSegmentDeg.toFixed(2);
    out[n].rotDeg = cur;
  }
  return { pose: out, finger, side, totalTwistDeg: +clamp(twistDeg, -45, 45).toFixed(2), perSegmentDeg: +perSegmentDeg.toFixed(2) };
}

// ---- 910 Finger Helper Bones ---------------------------------------------------
export function fingerHelperBones(profile, side, finger) {
  const chain = fingerChain(profile, side, finger);
  const w = fkWorldPositions(profile, {});
  const helpers = [];
  for (let i = 0; i < chain.joints.length; i++) {
    const a = w.get(chain.bones[i]).pos;
    const b = w.get(chain.bones[i + 1]).pos;
    helpers.push({
      name: `${finger}Helper${i + 1}_${side}`, parent: chain.bones[i],
      pos: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2].map((v) => +v.toFixed(5)),
    });
  }
  return { finger, side, helpers, helperCount: helpers.length };
}

// ---- 963 Finger Constraint -----------------------------------------------------
export function fingerConstraintCheck(pose, side) {
  const violations = [];
  let maxExcessDeg = 0;
  for (const f of FINGERS) {
    for (const s of FINGER_SEGMENTS[f]) {
      const name = fingerBoneName(f, s, side);
      const r = pose?.[name]?.rotDeg;
      if (!isVec3(r)) continue;
      if (s !== 'tip' && (r[2] < 0 || r[2] > 90)) {
        const excess = r[2] < 0 ? -r[2] : r[2] - 90;
        violations.push({ bone: name, axis: 2, kind: 'curl-out-of-range', value: +r[2].toFixed(2), limit: [0, 90] });
        maxExcessDeg = Math.max(maxExcessDeg, excess);
      }
      if (Math.abs(r[1]) > 30) {
        violations.push({ bone: name, axis: 1, kind: 'spread-out-of-range', value: +r[1].toFixed(2), limit: [-30, 30] });
        maxExcessDeg = Math.max(maxExcessDeg, Math.abs(r[1]) - 30);
      }
    }
  }
  return { side, ok: violations.length === 0, violations, violationCount: violations.length, maxExcessDeg: +maxExcessDeg.toFixed(2) };
}

// ---- 965 Finger Collision Proxy -------------------------------------------------
export function fingerCollisionProxies(profile, side) {
  const w = fkWorldPositions(profile, {});
  const proxies = [];
  for (const f of FINGERS) {
    for (const s of FINGER_SEGMENTS[f]) {
      const name = fingerBoneName(f, s, side);
      const b = boneByName(profile, name);
      const jw = w.get(name);
      if (!b || !jw) continue;
      proxies.push({ bone: name, center: jw.pos.map((v) => +v.toFixed(5)), radiusM: 0.01 }); // ngon ~20 mm duong kinh
    }
  }
  const overlaps = [];
  for (let i = 0; i < proxies.length; i++) {
    for (let j = i + 1; j < proxies.length; j++) {
      const d = dist(proxies[i].center, proxies[j].center);
      if (d < proxies[i].radiusM + proxies[j].radiusM) {
        overlaps.push({ a: proxies[i].bone, b: proxies[j].bone, distanceM: +d.toFixed(5), minDistanceM: proxies[i].radiusM + proxies[j].radiusM });
      }
    }
  }
  return { side, proxies, proxyCount: proxies.length, overlaps, overlapCount: overlaps.length, note: 'proxy hinh cau du lieu — can mesh de kiem va cham that' };
}

// ---- 966 Finger Weight Paint (du lieu goi y) ------------------------------------
export function fingerWeightPaint(profile, side) {
  const weights = {};
  for (const f of FINGERS) {
    const segs = FINGER_SEGMENTS[f];
    const per = [1, 0.8, 0.6, 0.4];
    segs.forEach((s, i) => { weights[fingerBoneName(f, s, side)] = per[i]; });
  }
  const present = Object.keys(weights).filter((n) => boneByName(profile, n));
  return { side, weights, boneCount: present.length, note: 'du lieu weight goi y — can mesh + module 28 de paint that' };
}

// ---- 968 Hand Skinning Validation -----------------------------------------------
export function handSkinningValidation(profile, pose, side) {
  const errors = [];
  const names = new Set((profile?.bones || []).map((b) => b.name));
  for (const n of fingerBoneNames(side)) {
    if (!names.has(n)) errors.push(`thieu xuong ngon: ${n}`);
    else {
      const b = boneByName(profile, n);
      if (!(b.lengthM > 0)) errors.push(`lengthM <= 0: ${n}`);
    }
  }
  if (!names.has(`hand_${side}`)) errors.push(`thieu hand_${side}`);
  if (pose) {
    const cc = fingerConstraintCheck(pose, side);
    for (const v of cc.violations) errors.push(`${v.bone}: ${v.kind} ${v.value}`);
  }
  return { side, ok: errors.length === 0, errors, errorCount: errors.length, note: 'chi kiem ten xuong/goc — khong co mesh/weight that de kiem skinning' };
}

// ---- 1405 Hand Height Correction -------------------------------------------------
export function handHeightCorrection(pose, profile, side, targetY = null) {
  const w = fkWorldPositions(profile, pose || {});
  const hand = w.get(`hand_${side}`);
  const shoulder = w.get(`shoulder_${side}`);
  const hips = w.get('hips');
  if (!hand || !shoulder) throw new Error(`handHeightCorrection: profile thieu hand_${side}/shoulder_${side}`);
  const upperArm = boneByName(profile, `upperArm_${side}`);
  const lowerArm = boneByName(profile, `lowerArm_${side}`);
  const armLengthM = +((upperArm?.lengthM || 0) + (lowerArm?.lengthM || 0)).toFixed(4);
  const target = targetY ?? (hips ? hips.pos[1] : shoulder.pos[1] - armLengthM);
  const deltaM = +(target - hand.pos[1]).toFixed(5);
  return {
    side, handY: +hand.pos[1].toFixed(5), shoulderY: +shoulder.pos[1].toFixed(5),
    targetY: +target.toFixed(5), deltaM, armLengthM,
    dropFromShoulderM: +(shoulder.pos[1] - hand.pos[1]).toFixed(5),
  };
}

// ---- 1446/1447 Hand + Finger Tracking (MAP landmark DA CO) ------------------------
// landmarks: mang 21 diem [x,y,z] met theo thu tu MediaPipe Hands:
// 0 wrist, 1-4 thumb, 5-8 index, 9-12 middle, 13-16 ring, 17-20 pinky.
// CHI MAP — detection can MediaPipe Hands that (module 53).
const HAND_LANDMARK_FINGERS = {
  thumb: [1, 2, 3, 4], index: [5, 6, 7, 8], middle: [9, 10, 11, 12],
  ring: [13, 14, 15, 16], pinky: [17, 18, 19, 20],
};
export function mapHandLandmarks(landmarks) {
  if (!Array.isArray(landmarks) || landmarks.length < 21 || !landmarks.every(isVec3)) {
    throw new Error('mapHandLandmarks: can mang 21 landmark [x,y,z] (MediaPipe Hands)');
  }
  const fingers = {};
  for (const [finger, idx] of Object.entries(HAND_LANDMARK_FINGERS)) {
    const [mcp, pip, dip, tip] = idx.map((i) => landmarks[i]);
    const base = landmarks[0]; // goc MCP do tu co tay (wrist) — diem goc chung
    // Goc gap = 180 - goc khop (ngon thang 180 do -> curl 0).
    const aMcp = jointAngleDeg(base, mcp, pip);
    const aPip = jointAngleDeg(mcp, pip, dip);
    const aDip = jointAngleDeg(pip, dip, tip);
    const mcpDeg = +(180 - aMcp).toFixed(1);
    const pipDeg = +(180 - aPip).toFixed(1);
    const dipDeg = +(180 - aDip).toFixed(1);
    fingers[finger] = {
      mcpDeg, pipDeg, dipDeg,
      curlDeg: +(clamp(mcpDeg + pipDeg + dipDeg, 0, 270)).toFixed(1),
      tipPos: [...tip],
    };
  }
  const indexDir = norm(sub(landmarks[8], landmarks[5]));
  const pinkyDir = norm(sub(landmarks[20], landmarks[17]));
  const spreadDeg = +(Math.acos(clamp(dot(indexDir, pinkyDir), -1, 1)) * 180 / Math.PI).toFixed(1);
  return {
    fingers, wristPos: [...landmarks[0]], spreadDeg,
    source: 'landmark-da-co',
    note: 'chi map landmark da detect — detection can MediaPipe Hands that (chua co o day)',
  };
}

// ---- 1472 Hand Locking ---------------------------------------------------------------
export function lockHand(pose, side) {
  const names = fingerBoneNames(side);
  const curlDeg = {};
  for (const n of names) curlDeg[n] = rotOf(pose, n)[2];
  return {
    pose: deepCopy(pose || {}), side, locked: true,
    lockedBones: [...names, `hand_${side}`],
    lockedBoneCount: names.length + 1,
    curlDeg,
  };
}
export function unlockHand(lock) {
  if (!lock || typeof lock !== 'object') throw new Error('unlockHand: can lock tu lockHand()');
  return { ...deepCopy(lock), locked: false };
}

// ---- 1945 Hand Rig Tree ----------------------------------------------------------------
export function buildHandRigTree(profile, side) {
  const handBone = boneByName(profile, `hand_${side}`);
  if (!handBone) throw new Error(`buildHandRigTree: profile thieu hand_${side}`);
  const byName = new Map(profile.bones.map((b) => [b.name, b]));
  const childrenOf = new Map();
  for (const b of profile.bones) {
    if (!b.parent) continue;
    if (!childrenOf.has(b.parent)) childrenOf.set(b.parent, []);
    childrenOf.get(b.parent).push(b.name);
  }
  const isHandBone = (n) => n === `hand_${side}` || fingerBoneNames(side).includes(n);
  const build = (name, depth) => ({
    name, depth,
    children: (childrenOf.get(name) || []).filter(isHandBone).map((c) => build(c, depth + 1)),
  });
  const tree = build(`hand_${side}`, 0);
  let nodeCount = 0; let maxDepth = 0; let leafCount = 0;
  const walk = (n) => {
    nodeCount += 1;
    maxDepth = Math.max(maxDepth, n.depth);
    if (!n.children.length) leafCount += 1;
    for (const c of n.children) walk(c);
  };
  walk(tree);
  return { tree, side, nodeCount, maxDepth, leafCount, fingerCount: FINGERS.length };
}
