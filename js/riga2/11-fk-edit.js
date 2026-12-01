// 11-fk-edit.js — RIGA 2.0 (nhom B)
// Lam gi: thao tac FK tren pose map {boneName: {rotDeg:[rx,ry,rz], pos:[x,y,z]}}:
//   rotateBone, setBoneRoll, setBoneLength, renameBone, mirrorPose,
//   normalizeTPose(profile).
// Gioi han:
//   - KHONG mutate input: moi ham tra ban copy sau (deep copy JSON — pose
//     la du lieu tran, khong co ham/class ben trong).
//   - setBoneLength can profile de biet xuong con; khong co profile thi
//     khong biet cay xuong nen tra pose nguyen (khong doan con theo ten).
//   - mirrorPose doi dau ry (yaw) va rz (roll), giu rx; day la quy uoc
//     guong qua mat phang YZ cho Euler XYZ — pose co xoay phuc tap (ca 3
//     truc lon) co the khong guong chinh xac tuyet doi.
//   - normalizeTPose tra rot 0 cho moi xuong: gia dinh vi tri xuong trong
//     profile VON la T-pose (tay ngang 90 do), nen rot 0 = T-pose.
//   - Don vi met, do. ES module, khong DOM, khong three, khong import.

function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function wrapDeg(a) { return ((a + 180) % 360 + 360) % 360 - 180; }
function isVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n));
}
function checkPose(pose, fn) {
  if (!pose || typeof pose !== 'object') throw new Error(`${fn}: pose phai la object {boneName:{rotDeg,pos}}`);
}
function checkBone(pose, bone, fn) {
  checkPose(pose, fn);
  if (!pose[bone]) throw new Error(`${fn}: pose khong co xuong '${bone}'`);
}

/**
 * rotateBone(pose, bone, eulerDeg) — cong them eulerDeg vao rotDeg hien tai
 * (tung thanh phan, wrap ve (-180,180]). Tra pose copy moi.
 */
export function rotateBone(pose, bone, eulerDeg) {
  checkBone(pose, bone, 'rotateBone');
  if (!isVec3(eulerDeg)) throw new Error('rotateBone: eulerDeg phai la [rx,ry,rz] do');
  const out = deepCopy(pose);
  const cur = out[bone].rotDeg && isVec3(out[bone].rotDeg) ? out[bone].rotDeg : [0, 0, 0];
  out[bone].rotDeg = [0, 1, 2].map((i) => wrapDeg(cur[i] + eulerDeg[i]));
  return out;
}

/**
 * setBoneRoll(pose, bone, rollDeg) — dat roll (quanh truc doc xuong,
 * quy uoc o day la rz trong Euler XYZ) ve rollDeg. Tra pose copy moi.
 */
export function setBoneRoll(pose, bone, rollDeg) {
  checkBone(pose, bone, 'setBoneRoll');
  if (!Number.isFinite(rollDeg)) throw new Error('setBoneRoll: rollDeg phai la so');
  const out = deepCopy(pose);
  const cur = out[bone].rotDeg && isVec3(out[bone].rotDeg) ? out[bone].rotDeg : [0, 0, 0];
  out[bone].rotDeg = [cur[0], cur[1], wrapDeg(rollDeg)];
  return out;
}

/**
 * setBoneLength(pose, boneName, newLength, profile=null)
 * Doi do dai xuong = doi pos cua (cac) xuong con truc tiep theo huong
 * xuong hien tai (tu pos xuong toi pos con), roi dich toan bo cay con
 * theo cung delta de giu nguyen tu the tuong doi phia duoi.
 * Khong co profile -> khong biet xuong con -> tra pose copy nguyen.
 * newLength phai > 0. Tra pose copy moi.
 */
export function setBoneLength(pose, boneName, newLength, profile = null) {
  checkBone(pose, boneName, 'setBoneLength');
  if (!Number.isFinite(newLength) || newLength <= 0) throw new Error('setBoneLength: newLength phai > 0');
  const out = deepCopy(pose);
  if (!profile || !Array.isArray(profile.bones)) return out; // khong biet cay: khong doi
  if (!isVec3(out[boneName].pos)) return out;
  const byName = {};
  for (const b of profile.bones) byName[b.name] = b;
  if (!byName[boneName]) return out;
  // Cay con: de quy qua parent.
  const childrenOf = (name) => profile.bones.filter((b) => b.parent === name).map((b) => b.name);
  const subtree = (name) => {
    const acc = [];
    for (const c of childrenOf(name)) { acc.push(c, ...subtree(c)); }
    return acc;
  };
  for (const child of childrenOf(boneName)) {
    if (!isVec3(out[child]?.pos)) continue;
    const dir = [
      out[child].pos[0] - out[boneName].pos[0],
      out[child].pos[1] - out[boneName].pos[1],
      out[child].pos[2] - out[boneName].pos[2],
    ];
    const d = Math.hypot(dir[0], dir[1], dir[2]);
    if (d < 1e-12) continue; // xuong con trung vi tri xuong cha: khong co huong
    const unit = [dir[0] / d, dir[1] / d, dir[2] / d];
    const newChildPos = [
      out[boneName].pos[0] + unit[0] * newLength,
      out[boneName].pos[1] + unit[1] * newLength,
      out[boneName].pos[2] + unit[2] * newLength,
    ];
    const delta = [
      newChildPos[0] - out[child].pos[0],
      newChildPos[1] - out[child].pos[1],
      newChildPos[2] - out[child].pos[2],
    ];
    for (const n of [child, ...subtree(child)]) {
      if (!isVec3(out[n]?.pos)) continue;
      out[n].pos = [out[n].pos[0] + delta[0], out[n].pos[1] + delta[1], out[n].pos[2] + delta[2]];
    }
  }
  return out;
}

/**
 * renameBone(pose, oldName, newName, profile=null)
 * Doi key trong pose; neu co profile thi tra ca profile copy voi ten xuong
 * va moi parent ref == oldName duoc doi theo.
 * Tra {pose, profile} (profile = null neu khong truyen vao).
 */
export function renameBone(pose, oldName, newName, profile = null) {
  checkBone(pose, oldName, 'renameBone');
  if (typeof newName !== 'string' || !newName) throw new Error('renameBone: newName phai la chuoi khong rong');
  if (pose[newName] && newName !== oldName) throw new Error(`renameBone: pose da co xuong '${newName}'`);
  const outPose = deepCopy(pose);
  outPose[newName] = outPose[oldName];
  delete outPose[oldName];
  let outProfile = null;
  if (profile) {
    outProfile = deepCopy(profile);
    if (Array.isArray(outProfile.bones)) {
      for (const b of outProfile.bones) {
        if (b.name === oldName) b.name = newName;
        if (b.parent === oldName) b.parent = newName;
      }
    }
    if (outProfile.ikChains) {
      for (const c of Object.values(outProfile.ikChains)) {
        for (const k of ['root', 'mid', 'end', 'effector']) if (c[k] === oldName) c[k] = newName;
      }
    }
  }
  return { pose: outPose, profile: outProfile };
}

/**
 * mirrorPose(pose) — guong qua mat phang YZ: doi _L <-> _R, dao dau x
 * cua pos, dao dau ry (yaw) va rz (roll), giu rx. Tra pose copy moi.
 * Guong 2 lan tra ve pose goc (sai so lam tron ~0).
 */
export function mirrorPose(pose) {
  checkPose(pose, 'mirrorPose');
  const out = {};
  for (const [name, v] of Object.entries(pose)) {
    let mirrored = name;
    if (name.endsWith('_L')) mirrored = name.slice(0, -2) + '_R';
    else if (name.endsWith('_R')) mirrored = name.slice(0, -2) + '_L';
    const rot = isVec3(v.rotDeg) ? v.rotDeg : [0, 0, 0];
    const pos = isVec3(v.pos) ? v.pos : [0, 0, 0];
    out[mirrored] = {
      rotDeg: [wrapDeg(rot[0]), wrapDeg(-rot[1]), wrapDeg(-rot[2])],
      pos: [-pos[0], pos[1], pos[2]],
    };
  }
  return out;
}

/**
 * normalizeTPose(profile) — pose T-pose: rot 0 moi xuong, pos lay tu
 * profile.bones (gia dinh profile von luu vi tri T-pose, tay ngang 90 do).
 * Tra pose map {boneName: {rotDeg:[0,0,0], pos:[...]}}.
 */
export function normalizeTPose(profile) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('normalizeTPose: profile can co bones[]');
  const pose = {};
  for (const b of profile.bones) {
    pose[b.name] = { rotDeg: [0, 0, 0], pos: Array.isArray(b.pos) ? [...b.pos] : [0, 0, 0] };
  }
  return pose;
}
