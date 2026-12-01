// 12-controls.js — RIGA 2.0 (nhom B)
// Lam gi: dinh nghia CONTROL THUAN (du lieu, khong DOM) cho IK/FK:
//   createIkTarget, createPoleTarget, createControlSet(profile),
//   moveIkTarget / movePoleTarget, getControlState / setControlState.
// Gioi han:
//   - Day CHI LA DU LIEU control (vi tri dich IK, vi tri pole, danh sach
//     xuong FK). Viec ve gizmo / handle / drag tren viewport thuoc UI
//     (riga2.html / module UI), khong co o day.
//   - Khong giai IK, khong cap nhat pose: moveIkTarget chi doi vi tri dich;
//     nguoi goi tu chay 09/10 de giai lai.
//   - moveIkTarget / movePoleTarget / setControlState MUTATE set truyen vao
//     va tra ve chinh set do (tien cho UI giu 1 set duy nhat); muon ban
//     sao thi dung getControlState (tra deep copy) truoc khi doi.
//   - Don vi met, do. ES module, khong DOM, khong three, khong import.

function isVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n));
}
function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }

/**
 * createIkTarget(name, bone, position) =>
 *   {name, bone, position:[x,y,z], enabled:true, type:'ik'}
 * name: ten control (vd 'ik_arm_L'); bone: xuong effector (vd 'hand_L').
 */
export function createIkTarget(name, bone, position) {
  if (typeof name !== 'string' || !name) throw new Error('createIkTarget: name phai la chuoi khong rong');
  if (typeof bone !== 'string' || !bone) throw new Error('createIkTarget: bone phai la chuoi khong rong');
  if (!isVec3(position)) throw new Error('createIkTarget: position phai la [x,y,z] so huu han');
  return { name, bone, position: [...position], enabled: true, type: 'ik' };
}

/**
 * createPoleTarget(chain) =>
 *   {name, chain, position:[x,y,z], enabled:true, type:'pole'}
 * chain: entry ikChains {root, mid, end, effector, pole} hoac chain day du
 * tu createIkChain (10). Vi tri pole mac dinh: chain.pole; neu khong co
 * thi dat sau lung root 0.3 m (huong -Z) — chi la gia tri khoi tao.
 */
export function createPoleTarget(chain) {
  if (!chain || typeof chain !== 'object') throw new Error('createPoleTarget: chain phai la object');
  const name = `pole_${chain.root || chain.mid || 'chain'}`;
  let position = [0, 0, -0.3];
  if (isVec3(chain.pole)) position = [...chain.pole];
  else if (isVec3(chain.rootPos)) position = [chain.rootPos[0], chain.rootPos[1], chain.rootPos[2] - 0.3];
  return { name, chain: chain.root || null, position, enabled: true, type: 'pole' };
}

/**
 * createControlSet(profile) =>
 *   {profileId, ikTargets:{chainKey: IkTarget}, poles:{chainKey: PoleTarget},
 *    fkControls:[boneName...]}
 * ikTargets: 1 target / chain, bone = effector, position mac dinh = vi tri
 *   effector trong profile (neu khong co thi rootPos + rest dir * tong do dai).
 * fkControls: toan bo ten xuong trong profile.bones.
 */
export function createControlSet(profile) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('createControlSet: profile can co bones[]');
  const byName = {};
  for (const b of profile.bones) byName[b.name] = b;
  const ikTargets = {};
  const poles = {};
  const chains = profile.ikChains || {};
  for (const [key, chain] of Object.entries(chains)) {
    const effBone = byName[chain.effector || chain.end];
    let pos;
    if (effBone && isVec3(effBone.pos)) {
      pos = [...effBone.pos];
    } else {
      // Fallback: root + huong xuong * tong do dai 2 doan.
      const rootBone = byName[chain.root];
      const midBone = byName[chain.mid];
      const rootPos = rootBone && isVec3(rootBone.pos) ? rootBone.pos : [0, 0, 0];
      const total = (Number.isFinite(rootBone?.lengthM) ? rootBone.lengthM : 0.3)
        + (Number.isFinite(midBone?.lengthM) ? midBone.lengthM : 0.3);
      const down = /Arm|hand/i.test(chain.root || '') ? [1, 0, 0] : [0, -1, 0];
      pos = [rootPos[0] + down[0] * total, rootPos[1] + down[1] * total, rootPos[2] + down[2] * total];
    }
    ikTargets[key] = createIkTarget(`ik_${key}`, chain.effector || chain.end, pos);
    poles[key] = createPoleTarget(chain);
  }
  return {
    profileId: profile.id || null,
    ikTargets,
    poles,
    fkControls: profile.bones.map((b) => b.name),
  };
}

// Tim target trong set theo key (vd 'arm_L') hoac theo target.name.
function findTarget(map, name) {
  if (map[name]) return map[name];
  for (const t of Object.values(map)) if (t.name === name) return t;
  return null;
}

/**
 * moveIkTarget(set, name, pos) — doi position cua IK target (key hoac name).
 * Mutate set, tra ve set. Throw neu khong tim thay target hoac pos sai.
 */
export function moveIkTarget(set, name, pos) {
  if (!set || !set.ikTargets) throw new Error('moveIkTarget: set khong co ikTargets');
  if (!isVec3(pos)) throw new Error('moveIkTarget: pos phai la [x,y,z] so huu han');
  const t = findTarget(set.ikTargets, name);
  if (!t) throw new Error(`moveIkTarget: khong co IK target '${name}'`);
  t.position = [...pos];
  return set;
}

/** movePoleTarget(set, name, pos) — nhu moveIkTarget, cho pole target. */
export function movePoleTarget(set, name, pos) {
  if (!set || !set.poles) throw new Error('movePoleTarget: set khong co poles');
  if (!isVec3(pos)) throw new Error('movePoleTarget: pos phai la [x,y,z] so huu han');
  const t = findTarget(set.poles, name);
  if (!t) throw new Error(`movePoleTarget: khong co pole target '${name}'`);
  t.position = [...pos];
  return set;
}

/**
 * getControlState(set) — snapshot deep copy:
 *   {ikTargets:{key:{position,enabled}}, poles:{key:{position,enabled}},
 *    fkControls:[...]} — dung de luu / so sanh / undo.
 */
export function getControlState(set) {
  if (!set) throw new Error('getControlState: set bat buoc');
  const snap = (map) => {
    const out = {};
    for (const [k, t] of Object.entries(map || {})) {
      out[k] = { position: [...t.position], enabled: !!t.enabled };
    }
    return out;
  };
  return {
    ikTargets: snap(set.ikTargets),
    poles: snap(set.poles),
    fkControls: [...(set.fkControls || [])],
  };
}

/**
 * setControlState(set, state) — ap snapshot (tu getControlState) len set.
 * Chi ap cac key da co trong set; key la / position sai thi bo qua (khong throw).
 * Mutate set, tra ve set.
 */
export function setControlState(set, state) {
  if (!set || !state) throw new Error('setControlState: set va state bat buoc');
  const apply = (map, patch) => {
    if (!map || !patch) return;
    for (const [k, v] of Object.entries(patch)) {
      const t = map[k];
      if (!t || !v) continue;
      if (isVec3(v.position)) t.position = [...v.position];
      if (typeof v.enabled === 'boolean') t.enabled = v.enabled;
    }
  };
  apply(set.ikTargets, state.ikTargets);
  apply(set.poles, state.poles);
  return set;
}
