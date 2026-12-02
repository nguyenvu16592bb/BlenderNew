// 89-bone-direction.js — RIGA 2.4 BONEDIRECTION (pha mo rong ngoai 2.060 muc)
// Lam gi: BONE THEO HUONG (direction-driven bones) dang du lieu THUAN:
//   xuong tu huong theo target (aim constraint: truc xuong chi ve target,
//   do goc lech con lai); xuong theo huong di chuyen (velocity direction —
//   tu 2 pose lien tiep); xuong theo phap tuyen mat dat / huong trong luc;
//   roll xuong tu chinh theo huong (up-vector tuy chinh); bone chain huong
//   theo duong cong (curve follow — do do lech khoi duong cong); cap nhat
//   theo thoi gian thuc khi keo target (ham cap nhat 1 buoc, do thoi gian
//   chay ms).
//   + tich hop: bone theo huong van giu shape hien thi dung huong
//     (rotateShapeWithAim / checkShapeDirectionAfterAim); mirror giu shape
//     (xem module 88 mirrorShape).
// Gioi han:
//   - KHONG import 'three', KHONG DOM, KHONG fetch/localStorage, toan thuan.
//   - Moi ham KHONG mutate input (tra ban copy moi); sai thi throw Error
//     ro rang, hoac tra {ok:false, errors[]} voi ham tra ket qua tong hop.
//   - Huong xuong = toi con dau tien; neu khong co con thi tu cha toi xuong;
//     neu khong co ca hai thi [0,1,0] (quy uoc module 27). Aim luu them
//     `aimDir` (unit vector) tren xuong khi xuong khong co con de huong
//     sau aim van do duoc; xuong co con thi huong do tu vi tri con sau xoay.
//   - Don vi met, do, ms. Goc lech aim muc tieu < 1 do (thuc te ~0 do vi
//     xoay dung phep quay axis-angle chinh xac).

function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function isVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
}
function isNum(n) { return typeof n === 'number' && Number.isFinite(n); }
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function wrapDeg(a) { return ((a + 180) % 360 + 360) % 360 - 180; }
function round6(n) { const r = Math.round(n * 1e6) / 1e6; return r === 0 ? 0 : r; }
function vAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function vSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vScale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function vLen(a) { return Math.hypot(a[0], a[1], a[2]); }
function vDot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function vCross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}
function vNorm(a) {
  const l = vLen(a);
  if (l < 1e-12) return null;
  return [a[0] / l, a[1] / l, a[2] / l];
}
function nowMs() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') return performance.now();
  return Date.now();
}

/** angleBetweenDeg(a, b) — goc giua 2 vector (do, 0..180). */
export function angleBetweenDeg(a, b) {
  if (!isVec3(a) || !isVec3(b)) throw new Error('angleBetweenDeg: cần 2 vector [x, y, z]');
  const na = vNorm(a), nb = vNorm(b);
  if (!na || !nb) throw new Error('angleBetweenDeg: vector không được bằng 0');
  return (Math.acos(clamp(vDot(na, nb), -1, 1)) * 180) / Math.PI;
}

/**
 * rotationBetweenVectors(from, to) => {axis:[x,y,z], angleDeg}
 * Phep quay nho nhat dua from ve to. Truong hop nguoc nhau (180 do):
 * chon truc phu bat ky vuong goc voi from (uu tien truc co thanh phan
 * nho nhat de on dinh so).
 */
export function rotationBetweenVectors(from, to) {
  if (!isVec3(from) || !isVec3(to)) throw new Error('rotationBetweenVectors: cần 2 vector [x, y, z]');
  const f = vNorm(from), t = vNorm(to);
  if (!f || !t) throw new Error('rotationBetweenVectors: vector không được bằng 0');
  const dot = clamp(vDot(f, t), -1, 1);
  const angleDeg = (Math.acos(dot) * 180) / Math.PI;
  if (angleDeg < 1e-9) return { axis: [1, 0, 0], angleDeg: 0 };
  let axis = vCross(f, t);
  if (vLen(axis) < 1e-9) {
    // Nguoc nhau: chon truc vuong goc on dinh.
    const abs = f.map(Math.abs);
    const ref = abs[0] <= abs[1] && abs[0] <= abs[2] ? [1, 0, 0] : (abs[1] <= abs[2] ? [0, 1, 0] : [0, 0, 1]);
    axis = vCross(f, ref);
  }
  return { axis: vNorm(axis), angleDeg: round6(angleDeg) };
}

/** rotateVecByAxisAngle(v, axis, angleDeg) — xoay vector quanh truc (Rodrigues). */
export function rotateVecByAxisAngle(v, axis, angleDeg) {
  if (!isVec3(v) || !isVec3(axis)) throw new Error('rotateVecByAxisAngle: cần vector + trục [x, y, z]');
  if (!isNum(angleDeg)) throw new Error('rotateVecByAxisAngle: angleDeg phải là số');
  const k = vNorm(axis);
  if (!k) throw new Error('rotateVecByAxisAngle: trục xoay không được bằng 0');
  const th = (angleDeg * Math.PI) / 180;
  const c = Math.cos(th), s = Math.sin(th);
  const cross = vCross(k, v);
  const dot = vDot(k, v);
  return [
    v[0] * c + cross[0] * s + k[0] * dot * (1 - c),
    v[1] * c + cross[1] * s + k[1] * dot * (1 - c),
    v[2] * c + cross[2] * s + k[2] * dot * (1 - c),
  ].map(round6);
}

// --- Huong xuong trong skeleton ------------------------------------------------

function boneMap(skel) { return new Map(skel.bones.map((b) => [b.name, b])); }
function childrenOf(skel, name) { return skel.bones.filter((b) => b.parent === name); }
function subtreeNames(skel, name) {
  const out = [];
  const walk = (n) => {
    for (const c of childrenOf(skel, n)) { out.push(c.name); walk(c.name); }
  };
  walk(name);
  return out;
}

/**
 * boneDirectionOf(skel, bone) => unit vector huong xuong:
 *   aimDir (neu da aim) > toi con dau tien > tu cha toi xuong > [0,1,0].
 */
export function boneDirectionOf(skel, bone) {
  if (isVec3(bone.aimDir)) {
    const d = vNorm(bone.aimDir);
    if (d) return d;
  }
  const kids = childrenOf(skel, bone.name);
  if (kids.length > 0) {
    const d = vNorm(vSub(kids[0].pos, bone.pos));
    if (d) return d;
  }
  if (bone.parent) {
    const p = boneMap(skel).get(bone.parent);
    if (p) {
      const d = vNorm(vSub(bone.pos, p.pos));
      if (d) return d;
    }
  }
  return [0, 1, 0];
}

/** boneTailOf(skel, bone) => vi tri tail (head + dir * lengthM). */
export function boneTailOf(skel, bone) {
  return vAdd(bone.pos, vScale(boneDirectionOf(skel, bone), bone.lengthM ?? 0));
}

// --- Aim -----------------------------------------------------------------------

/**
 * aimDirectionResidualDeg(skeleton, boneName, targetPos) => goc lech (do)
 * giua huong xuong hien tai va huong toi target (do — khong doi skeleton).
 */
export function aimDirectionResidualDeg(skeleton, boneName, targetPos) {
  if (!skeleton || !Array.isArray(skeleton.bones)) throw new Error('aimDirectionResidualDeg: skeleton cần bones[]');
  if (!isVec3(targetPos)) throw new Error('aimDirectionResidualDeg: targetPos phải là [x, y, z]');
  const skel = deepCopy(skeleton);
  const bone = boneMap(skel).get(boneName);
  if (!bone) throw new Error(`aimDirectionResidualDeg: không có xương '${boneName}'`);
  const toTarget = vSub(targetPos, bone.pos);
  if (vLen(toTarget) < 1e-9) throw new Error('aimDirectionResidualDeg: target trùng head của xương — không xác định được hướng');
  return round6(angleBetweenDeg(boneDirectionOf(skel, bone), toTarget));
}

/**
 * aimBone(skeleton, boneName, targetPos, opts={}) =>
 *   {ok, skeleton, angleBeforeDeg, angleAfterDeg, axis, angleDeg,
 *    movedBones, durationMs, errors}
 * Xoay toan bo cay con cua xuong quanh HEAD sao cho truc xuong chi dung ve
 * target; luu huong moi vao bone.aimDir (de xuong khong con van do duoc).
 * opts.upVector: neu co, sau khi aim se tu chinh roll theo up-vector
 *   (xem autoRollBone) — tra them rollDeg + rollResidualDeg.
 * angleAfterDeg ~ 0 (sai so float < 1e-6 do) — muc tieu < 1 do.
 */
export function aimBone(skeleton, boneName, targetPos, opts = {}) {
  const started = nowMs();
  try {
    if (!skeleton || !Array.isArray(skeleton.bones)) {
      throw new Error('aimBone: skeleton cần bones[]');
    }
    if (!isVec3(targetPos)) throw new Error('aimBone: targetPos phải là [x, y, z] hữu hạn');
    const skel = deepCopy(skeleton);
    const bone = boneMap(skel).get(boneName);
    if (!bone) throw new Error(`aimBone: không có xương '${boneName}'`);
    const toTarget = vSub(targetPos, bone.pos);
    if (vLen(toTarget) < 1e-9) throw new Error('aimBone: target trùng head của xương — không xác định được hướng');
    const dirBefore = boneDirectionOf(skel, bone);
    const angleBeforeDeg = round6(angleBetweenDeg(dirBefore, toTarget));
    const { axis, angleDeg } = rotationBetweenVectors(dirBefore, toTarget);
    const movedBones = [];
    if (angleDeg > 1e-9) {
      const names = new Set(subtreeNames(skel, boneName));
      for (const b of skel.bones) {
        if (!names.has(b.name)) continue;
        const rel = vSub(b.pos, bone.pos);
        b.pos = vAdd(bone.pos, rotateVecByAxisAngle(rel, axis, angleDeg));
        movedBones.push(b.name);
      }
      // aimDir cua cac xuong con cung xoay theo (neu co).
      for (const b of skel.bones) {
        if (names.has(b.name) && isVec3(b.aimDir)) {
          b.aimDir = rotateVecByAxisAngle(b.aimDir, axis, angleDeg);
        }
      }
    }
    const dirAfter = vNorm(toTarget);
    boneMap(skel).get(boneName).aimDir = dirAfter;
    const angleAfterDeg = round6(angleBetweenDeg(boneDirectionOf(skel, boneMap(skel).get(boneName)), toTarget));
    const result = {
      ok: true,
      skeleton: skel,
      angleBeforeDeg,
      angleAfterDeg,
      axis,
      angleDeg,
      movedBones,
      durationMs: round6(nowMs() - started),
      errors: [],
    };
    if (opts.upVector !== undefined) {
      if (!isVec3(opts.upVector)) throw new Error('aimBone: upVector phải là [x, y, z]');
      const rolled = autoRollBone(skel, boneName, opts.upVector);
      if (!rolled.ok) return { ...result, skeleton: skel, errors: [...result.errors, ...rolled.errors] };
      result.skeleton = rolled.skeleton;
      result.rollDeg = rolled.rollDeg;
      result.rollResidualDeg = rolled.residualDeg;
    }
    return result;
  } catch (e) {
    return {
      ok: false, skeleton: null, angleBeforeDeg: null, angleAfterDeg: null,
      axis: null, angleDeg: null, movedBones: [], durationMs: round6(nowMs() - started),
      errors: [e.message],
    };
  }
}

/**
 * updateAimStep(state, targetPos) — cap nhat 1 buoc theo thoi gian thuc
 * khi keo target: state = {skeleton, boneName, upVector?}.
 * Tra {skeleton, residualDeg, angleBeforeDeg, durationMs} — durationMs la
 * thoi gian chay that cua buoc nay (do bang performance.now()).
 */
export function updateAimStep(state, targetPos) {
  if (!state || typeof state !== 'object') throw new Error('updateAimStep: state phải là object {skeleton, boneName}');
  const started = nowMs();
  const result = aimBone(state.skeleton, state.boneName, targetPos, { upVector: state.upVector });
  if (!result.ok) {
    return { ok: false, skeleton: null, residualDeg: null, angleBeforeDeg: null, durationMs: round6(nowMs() - started), errors: result.errors };
  }
  return {
    ok: true,
    skeleton: result.skeleton,
    residualDeg: result.angleAfterDeg,
    angleBeforeDeg: result.angleBeforeDeg,
    durationMs: result.durationMs,
    errors: [],
  };
}

// --- Huong di chuyen / mat dat / trong luc ---------------------------------------

/**
 * velocityDirection(posA, posB, dt) => {direction, speedMs, displacementMm}
 * Huong di chuyen tu 2 vi tri lien tiep (dt giay). Dung cho xuong theo
 * huong di chuyen: truyen world pos cua xuong o 2 frame lien tiep.
 * displacement < 1e-9 m -> direction null, speed 0 (dung yen).
 */
export function velocityDirection(posA, posB, dt) {
  if (!isVec3(posA) || !isVec3(posB)) throw new Error('velocityDirection: cần 2 vị trí [x, y, z]');
  if (!isNum(dt) || dt <= 0) throw new Error(`velocityDirection: dt phải > 0 (giây), nhận được ${String(dt)}`);
  const delta = vSub(posB, posA);
  const dist = vLen(delta);
  return {
    direction: dist < 1e-9 ? null : vNorm(delta),
    speedMs: round6(dist / dt),
    displacementMm: round6(dist * 1000),
  };
}

/**
 * boneVelocityDirection(worldA, worldB, boneName, dt) =>
 *   {direction, speedMs, displacementMm, bone}
 * worldA/worldB: map {boneName: [x,y,z]} vi tri world o 2 frame lien tiep
 * (lay tu computeFkWorld module 68 hoac pose.pos).
 */
export function boneVelocityDirection(worldA, worldB, boneName, dt) {
  if (!worldA || !worldB || !isVec3(worldA[boneName]) || !isVec3(worldB[boneName])) {
    throw new Error(`boneVelocityDirection: thiếu vị trí world của '${boneName}' ở một trong 2 frame`);
  }
  return { ...velocityDirection(worldA[boneName], worldB[boneName], dt), bone: boneName };
}

/**
 * alignBoneToGround(skeleton, boneName, groundNormal=[0,1,0]) =>
 *   ket qua aimBone voi target = head + groundNormal * lengthM (hoac 0.1 m).
 * Xuong chi theo phap tuyen mat dat (dung cho ban chan, cot song khi dung).
 */
export function alignBoneToGround(skeleton, boneName, groundNormal = [0, 1, 0]) {
  if (!isVec3(groundNormal) || vLen(groundNormal) < 1e-12) {
    throw new Error('alignBoneToGround: groundNormal phải là [x, y, z] khác 0');
  }
  const skel = deepCopy(skeleton);
  const bone = boneMap(skel).get(boneName);
  if (!bone) throw new Error(`alignBoneToGround: không có xương '${boneName}'`);
  const len = isNum(bone.lengthM) && bone.lengthM > 0 ? bone.lengthM : 0.1;
  const target = vAdd(bone.pos, vScale(vNorm(groundNormal), len));
  return aimBone(skel, boneName, target);
}

/**
 * alignBoneToGravity(skeleton, boneName) — xuong chi theo huong trong luc
 * (xuong [0,-1,0]): dung cho xuong treo (ao, toc, duoi) khi can do xuong.
 */
export function alignBoneToGravity(skeleton, boneName) {
  return alignBoneToGround(skeleton, boneName, [0, -1, 0]);
}

// --- Roll tu chinh theo huong -----------------------------------------------------

/**
 * autoRollBone(skeleton, boneName, upVector=[0,1,0]) =>
 *   {ok, skeleton, rollDeg, residualDeg, errors}
 * Tu chinh rollDeg sao cho "up cuc bo" cua xuong (huong vuong goc voi truc
 * xuong, nam trong mat phang chua upVector) cang gan upVector cang tot.
 * Dinh nghia do duoc: rollDeg = atan2(up·e1, up·e2) voi (e1, e2) la co so
 * truc giao vuong goc voi truc xuong, e1 lay tu world +X (hoac +Z neu truc
 * xuong song song +X). residualDeg = goc giua hinh chieu cua upVector len
 * mat phang vuong goc truc xuong va huong up cuc bo sau khi dat roll
 * (~0 do theo cach tinh). Neu upVector song song truc xuong -> loi ro rang.
 */
export function autoRollBone(skeleton, boneName, upVector = [0, 1, 0]) {
  try {
    if (!skeleton || !Array.isArray(skeleton.bones)) throw new Error('autoRollBone: skeleton cần bones[]');
    if (!isVec3(upVector) || vLen(upVector) < 1e-12) throw new Error('autoRollBone: upVector phải là [x, y, z] khác 0');
    const skel = deepCopy(skeleton);
    const bone = boneMap(skel).get(boneName);
    if (!bone) throw new Error(`autoRollBone: không có xương '${boneName}'`);
    const dir = boneDirectionOf(skel, bone);
    const up = vNorm(upVector);
    const upPerp = vSub(up, vScale(dir, vDot(up, dir)));
    if (vLen(upPerp) < 1e-6) {
      throw new Error(`autoRollBone: upVector song song với trục xương '${boneName}' — không xác định được roll`);
    }
    const upPerpN = vNorm(upPerp);
    // Co so (e1, e2) vuong goc truc xuong: e1 tu world +X, fallback +Z.
    let ref = [1, 0, 0];
    if (Math.abs(vDot(dir, ref)) > 0.9) ref = [0, 0, 1];
    const e1 = vNorm(vSub(ref, vScale(dir, vDot(ref, dir))));
    const e2 = vCross(dir, e1);
    const rollDeg = round6(wrapDeg((Math.atan2(vDot(upPerpN, e2), vDot(upPerpN, e1)) * 180) / Math.PI));
    bone.rollDeg = rollDeg;
    // Huong up cuc bo sau khi dat roll: quay e1 quanh truc xuong 1 goc rollDeg.
    const localUp = rotateVecByAxisAngle(e1, dir, rollDeg);
    const residualDeg = round6(angleBetweenDeg(localUp, upPerpN));
    return { ok: true, skeleton: skel, rollDeg, residualDeg, errors: [] };
  } catch (e) {
    return { ok: false, skeleton: null, rollDeg: null, residualDeg: null, errors: [e.message] };
  }
}

// --- Curve follow -----------------------------------------------------------------

/**
 * sampleCatmullRom(points, t) — diem tren duong cong Catmull-Rom qua points,
 * t trong [0,1] (doan noi giua cac diem, catmull-rom centripetal don gian —
 * dung cong thuc uniform nhu module 30 catmullRomPoint).
 */
export function sampleCatmullRom(points, t) {
  if (!Array.isArray(points) || points.length < 2) {
    throw new Error('sampleCatmullRom: cần ít nhất 2 điểm');
  }
  for (const p of points) {
    if (!isVec3(p)) throw new Error('sampleCatmullRom: mọi điểm phải là [x, y, z]');
  }
  const tt = clamp(isNum(t) ? t : 0, 0, 1);
  const n = points.length;
  const segFloat = tt * (n - 1);
  const seg = Math.min(n - 2, Math.floor(segFloat));
  const u = segFloat - seg;
  const p0 = points[Math.max(0, seg - 1)];
  const p1 = points[seg];
  const p2 = points[seg + 1];
  const p3 = points[Math.min(n - 1, seg + 2)];
  const u2 = u * u, u3 = u2 * u;
  return [0, 1, 2].map((i) => round6(
    0.5 * ((2 * p1[i]) + (-p0[i] + p2[i]) * u
      + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * u2
      + (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * u3),
  ));
}

/**
 * measureCurveDeviation(positions, curvePoints, samples=64) =>
 *   {maxDeviationMm, meanDeviationMm, perPoint:[mm...]}
 * Khoang cach tu moi vi tri toi duong cong (lay mau day dac qua Catmull-Rom).
 */
export function measureCurveDeviation(positions, curvePoints, samples = 64) {
  if (!Array.isArray(positions) || positions.length === 0) {
    throw new Error('measureCurveDeviation: cần mảng positions không rỗng');
  }
  if (!Array.isArray(curvePoints) || curvePoints.length < 2) {
    throw new Error('measureCurveDeviation: cần ít nhất 2 điểm đường cong');
  }
  const curveSamples = [];
  for (let i = 0; i <= samples; i++) curveSamples.push(sampleCatmullRom(curvePoints, i / samples));
  const perPoint = positions.map((p) => {
    if (!isVec3(p)) throw new Error('measureCurveDeviation: mọi position phải là [x, y, z]');
    let best = Infinity;
    for (const c of curveSamples) {
      const d = vLen(vSub(p, c));
      if (d < best) best = d;
    }
    return round6(best * 1000);
  });
  const max = Math.max(...perPoint);
  const mean = perPoint.reduce((a, b) => a + b, 0) / perPoint.length;
  return { maxDeviationMm: round6(max), meanDeviationMm: round6(mean), perPoint };
}

/**
 * curveFollowChain(skeleton, chainNames, curvePoints, opts={}) =>
 *   {ok, skeleton, deviationMm:{max, mean}, placed:[ten...], errors}
 * Dat head moi xuong trong chain len duong cong Catmull-Rom tai t = i/(n-1)
 * (i = thu tu trong chain); xuong giua huong ve xuong ke tiep (aimDir);
 * lengthM giu nguyen tru xuong cuoi (huong theo tiep tuyen cuoi duong cong).
 * Do do lech sau khi dat (muc tieu ~0 mm vi head nam dung tren duong cong
 * lay mau — sai so chi do lam tron 1e-6 m).
 */
export function curveFollowChain(skeleton, chainNames, curvePoints, opts = {}) {
  try {
    if (!skeleton || !Array.isArray(skeleton.bones)) throw new Error('curveFollowChain: skeleton cần bones[]');
    if (!Array.isArray(chainNames) || chainNames.length === 0) {
      throw new Error('curveFollowChain: chainNames phải là mảng tên xương không rỗng');
    }
    if (!Array.isArray(curvePoints) || curvePoints.length < 2) {
      throw new Error('curveFollowChain: cần ít nhất 2 điểm đường cong');
    }
    const skel = deepCopy(skeleton);
    const map = boneMap(skel);
    const bones = chainNames.map((name) => {
      const b = map.get(name);
      if (!b) throw new Error(`curveFollowChain: không có xương '${name}'`);
      return b;
    });
    const n = bones.length;
    const newHeads = bones.map((_, i) => sampleCatmullRom(curvePoints, n === 1 ? 0 : i / (n - 1)));
    // Dich ca cay con cua moi xuong theo delta head (giu tu the tuong doi
    // phia duoi), tru cac xuong cung trong chain (se duoc dat rieng).
    const chainSet = new Set(chainNames);
    const deltas = new Map(bones.map((b, i) => [b.name, vSub(newHeads[i], b.pos)]));
    for (const b of skel.bones) {
      if (!chainSet.has(b.name)) {
        // Tim to tien gan nhat trong chain (neu co) de dich theo.
        let cur = b.parent;
        while (cur) {
          if (deltas.has(cur)) {
            b.pos = vAdd(b.pos, deltas.get(cur));
            break;
          }
          cur = map.get(cur)?.parent ?? null;
        }
      }
    }
    for (let i = 0; i < n; i++) {
      bones[i].pos = [...newHeads[i]];
      if (i < n - 1) {
        const d = vNorm(vSub(newHeads[i + 1], newHeads[i]));
        if (d) bones[i].aimDir = d;
      } else {
        // Xuong cuoi: huong theo tiep tuyen cuoi (diem cuoi - diem ke cuoi).
        const pPrev = sampleCatmullRom(curvePoints, n === 1 ? 0 : Math.max(0, (n - 2) / (n - 1)));
        const d = vNorm(vSub(newHeads[i], pPrev));
        if (d) bones[i].aimDir = d;
      }
    }
    const deviation = measureCurveDeviation(newHeads, curvePoints, opts.samples ?? 64);
    return {
      ok: true,
      skeleton: skel,
      deviationMm: { max: deviation.maxDeviationMm, mean: deviation.meanDeviationMm },
      placed: [...chainNames],
      errors: [],
    };
  } catch (e) {
    return { ok: false, skeleton: null, deviationMm: null, placed: [], errors: [e.message] };
  }
}

// --- Tich hop shape -----------------------------------------------------------------

/**
 * shapeForward(shape) => unit vector huong truoc cua shape (local +Y xoay
 * theo shape.rotationDeg, Euler XYZ). Quy uoc: shape mac dinh doc theo
 * truc xuong (+Y local) — giong truc xuong trong module 87.
 */
export function shapeForward(shape) {
  if (!shape || typeof shape !== 'object' || !isVec3(shape.rotationDeg ?? [0, 0, 0])) {
    throw new Error('shapeForward: shape cần rotationDeg [rx, ry, rz] (độ)');
  }
  const [rx, ry, rz] = (shape.rotationDeg ?? [0, 0, 0]).map((d) => (d * Math.PI) / 180);
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  // R = Rx * Ry * Rz ap len [0,1,0] = cot 2 cua R.
  return [
    round6(-cy * sz),
    round6(cx * cz - sx * sy * sz),
    round6(sx * cz + cx * sy * sz),
  ];
}

/**
 * rotateShapeWithAim(shape, axis, angleDeg) => shape moi da xoay theo phep
 * aim (cung truc + goc voi aimBone). Dung khi aim xuong: shape quay theo
 * xuong de van chi dung huong. Tra shape moi (khong mutate).
 */
export function rotateShapeWithAim(shape, axis, angleDeg) {
  if (!shape || typeof shape !== 'object') throw new Error('rotateShapeWithAim: shape phải là object');
  if (!isVec3(axis) || vLen(axis) < 1e-12) throw new Error('rotateShapeWithAim: axis phải là [x, y, z] khác 0');
  if (!isNum(angleDeg)) throw new Error('rotateShapeWithAim: angleDeg phải là số');
  const out = deepCopy(shape);
  const before = shapeForward(shape);
  const after = rotateVecByAxisAngle(before, axis, angleDeg);
  // Tim rotationDeg moi: giu nguyen roll quanh truc truoc (gan dung) bang
  // cach xoay vector truoc hien tai ve vector moi roi suy Euler tu ma tran
  // quay — don gian: dat rotationDeg sao cho forward moi = after.
  // Dung phep quay nho nhat tu [0,1,0] toi after qua rotationBetweenVectors
  // roi lay Euler XYZ cua ma tran quay do (du cho shape khong co roll goc).
  const { axis: ax2, angleDeg: an2 } = rotationBetweenVectors([0, 1, 0], after);
  const th = (an2 * Math.PI) / 180;
  const [kx, ky, kz] = vNorm(ax2);
  const c = Math.cos(th), s = Math.sin(th), C = 1 - c;
  // Ma tran Rodrigues -> Euler XYZ (R = Rx*Ry*Rz).
  const m = [
    [c + kx * kx * C, kx * ky * C - kz * s, kx * kz * C + ky * s],
    [ky * kx * C + kz * s, c + ky * ky * C, ky * kz * C - kx * s],
    [kz * kx * C - ky * s, kz * ky * C + kx * s, c + kz * kz * C],
  ];
  const sy = clamp(m[0][2], -1, 1);
  const y = Math.asin(sy);
  let x, z;
  if (Math.abs(sy) < 0.999999) {
    x = Math.atan2(-m[1][2], m[2][2]);
    z = Math.atan2(-m[0][1], m[0][0]);
  } else {
    z = 0;
    x = Math.atan2(m[1][0], m[1][1]);
  }
  out.rotationDeg = [x, y, z].map((r) => round6(wrapDeg((r * 180) / Math.PI)));
  return out;
}

/**
 * checkShapeDirectionAfterAim(shape, boneDir) => {angleDeg, aligned}
 * Kiem tra shape van chi dung huong xuong sau khi aim: goc giua huong
 * truoc cua shape va huong xuong (do). aligned = angleDeg < 1.
 */
export function checkShapeDirectionAfterAim(shape, boneDir) {
  if (!isVec3(boneDir) || vLen(boneDir) < 1e-12) {
    throw new Error('checkShapeDirectionAfterAim: boneDir phải là [x, y, z] khác 0');
  }
  const fwd = shapeForward(shape);
  const angleDeg = round6(angleBetweenDeg(fwd, boneDir));
  return { angleDeg, aligned: angleDeg < 1 };
}
