// 41-fk-pose.js — RIGA 2.1 (nhom A2)
// Lam gi: FK day du + Pose Editor tren pose map {boneName:{rotDeg:[rx,ry,rz], pos:[x,y,z]}}:
//   - FK Chain Builder (build/duplicate/mirror/reorder/weight), multi-select,
//     batch rotate/transform, transform limits (hinge limit cua profile),
//     isolate/lock/filter bone, control shape/visibility (du lieu thuan).
//   - Rotation: Euler (6 thu tu) + quaternion + axis-angle, rotationOffset/
//     Pivot/Inheritance/Influence/Blending/Interpolation/Smoothing/Damping/
//     Constraint/Correction, gimbalVisualization, rotationContinuity.
//   - FK record/bake (clip thuan), Catmull-Rom smoothing (tu viet cho pose
//     map theo y tuong module 18), retarget/compare/validate pose.
//   - Pose Editor: relax/breakdown/exaggerate/offset/stabilize/correct,
//     space convert (local<->world), pose library (Map trong bo nho),
//     search/thumbnail/bookmark/category/tag/batch/blend/interpolation/
//     compare/validate/retiming/baking/symmetry/hotkeys/selection sets,
//     12 preset (T-Pose ... Death) theo profile human, validate duoc.
// Gioi han (that):
//   - Module THUAN, tu chua: khong import module khac (tien le module 10:
//     quat/Euler/CR duoc viet lai cuc bo de tranh vong phu thuoc), khong DOM,
//     khong three, khong fetch, khong localStorage, khong side-effect.
//   - Khong mutate input: moi ham tra ban copy (JSON deep copy cho pose/
//     clip; Map moi cho library/selection sets).
//   - Pose map chi mang rotDeg (Euler, do) + pos (m); scale la truong tuy
//     chon [sx,sy,sz] neu co. Pose preset chi xoay (khong doi pos goc).
//   - poseSpaceConvert gia dinh pos trong pose map la OFFSET TUONG DOI so
//     voi parent (nhu profile.bones[].pos); pose co pos tuyet doi se cho
//     ket qua sai — ghi ro trong header ham.
//   - fkSmoothMotion dung kernel Catmull-Rom theo chi so mau (nhu 18),
//     gia dinh times gan deu; clip times khong deu nen fkBakeAnimation
//     truoc roi moi smooth.
//   - Gimbal: chi canh bao khi goc giua (truc thu 2 cua order) |.| > 80 do;
//     khong tu sua Euler (nguoi goi tu doi order hoac dung quaternion).
//   - Don vi met, do (radian chi trong math noi bo). ES module.

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

export const ROTATION_ORDERS = ['XYZ', 'XZY', 'YXZ', 'YZX', 'ZXY', 'ZYX'];
const AXIS_INDEX = { x: 0, y: 1, z: 2 };
const CYCLIC = new Set(['XYZ', 'YZX', 'ZXY']);

function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }
export function wrapDeg(a) { return ((a + 180) % 360 + 360) % 360 - 180; }
export function lerpAngleDeg(a, b, t) {
  const d = ((b - a + 540) % 360) - 180;
  return a + d * t;
}
function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function isVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n));
}
function checkPose(pose, fn) {
  if (!pose || typeof pose !== 'object' || Array.isArray(pose)) {
    throw new Error(`${fn}: pose phai la object {boneName:{rotDeg,pos}}`);
  }
}
function rotOf(entry) {
  return entry && isVec3(entry.rotDeg) ? [...entry.rotDeg] : [0, 0, 0];
}
function posOf(entry) {
  return entry && isVec3(entry.pos) ? [...entry.pos] : [0, 0, 0];
}
function checkOrder(order, fn) {
  if (!ROTATION_ORDERS.includes(order)) {
    throw new Error(`${fn}: order phai la 1 trong ${ROTATION_ORDERS.join('/')}, nhan duoc '${order}'`);
  }
}

// --- Ma tran xoay 3x3 (mang long nhau) ------------------------------------
function matMul(A, B) {
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    C[i][j] = A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j];
  }
  return C;
}
function matTranspose(A) {
  return [[A[0][0], A[1][0], A[2][0]], [A[0][1], A[1][1], A[2][1]], [A[0][2], A[1][2], A[2][2]]];
}
function matVec(A, v) {
  return [
    A[0][0] * v[0] + A[0][1] * v[1] + A[0][2] * v[2],
    A[1][0] * v[0] + A[1][1] * v[1] + A[1][2] * v[2],
    A[2][0] * v[0] + A[2][1] * v[1] + A[2][2] * v[2],
  ];
}
function axisMat(axis, angleDeg) {
  const a = angleDeg * DEG;
  const c = Math.cos(a), s = Math.sin(a);
  if (axis === 'x') return [[1, 0, 0], [0, c, -s], [0, s, c]];
  if (axis === 'y') return [[c, 0, s], [0, 1, 0], [-s, 0, c]];
  return [[c, -s, 0], [s, c, 0], [0, 0, 1]];
}
function rotationDeviationDeg(R1, R2) {
  const d = matMul(matTranspose(R1), R2);
  const trace = d[0][0] + d[1][1] + d[2][2];
  return Math.acos(clamp((trace - 1) / 2, -1, 1)) * RAD;
}

/**
 * eulerToMat(eulerDeg, order='XYZ') — R = M(o0)*M(o1)*M(o2), voi o0/o1/o2
 * la cac truc trong order, goc lay theo truc (rx cho x, ry cho y, rz cho z).
 */
export function eulerToMat(eulerDeg, order = 'XYZ') {
  checkOrder(order, 'eulerToMat');
  if (!isVec3(eulerDeg)) throw new Error('eulerToMat: eulerDeg phai la [rx,ry,rz] do');
  const ang = { x: eulerDeg[0], y: eulerDeg[1], z: eulerDeg[2] };
  const axes = order.toLowerCase().split('');
  let R = axisMat(axes[0], ang[axes[0]]);
  R = matMul(R, axisMat(axes[1], ang[axes[1]]));
  R = matMul(R, axisMat(axes[2], ang[axes[2]]));
  return R;
}

/**
 * matToEulerDeg(m, order='XYZ') — nguoc cua eulerToMat.
 * Cong thuc tong quat (suy tu cot k / hang i cua R = Ri(a)Rj(b)Rk(c),
 * sigma = +1 neu order vong (XYZ/YZX/ZXY), -1 neu nguoc vong):
 *   sin b = sigma*R[i][k]; a = atan2(-sigma*R[j][k], R[k][k]);
 *   c = atan2(-sigma*R[i][j], R[i][i]). Gimbal (|sin b| ~ 1): a = 0,
 *   c = atan2(sigma*R[j][i], R[i][i]).
 */
export function matToEulerDeg(m, order = 'XYZ') {
  checkOrder(order, 'matToEulerDeg');
  const axes = order.toLowerCase().split('');
  const [i, j, k] = axes.map((a) => AXIS_INDEX[a]);
  const sigma = CYCLIC.has(order) ? 1 : -1;
  const sinB = clamp(sigma * m[i][k], -1, 1);
  const out = [0, 0, 0];
  let a, b, c;
  if (Math.abs(sinB) >= 1 - 1e-6) {
    // Gimbal lock: mat 1 bac tu do — dat a = 0, don het vao c.
    b = Math.asin(sinB) * RAD;
    a = 0;
    c = Math.atan2(sigma * m[j][i], m[i][i]) * RAD;
  } else {
    b = Math.asin(sinB) * RAD;
    a = Math.atan2(-sigma * m[j][k], m[k][k]) * RAD;
    c = Math.atan2(-sigma * m[i][j], m[i][i]) * RAD;
  }
  out[AXIS_INDEX[axes[0]]] = wrapDeg(a);
  out[AXIS_INDEX[axes[1]]] = wrapDeg(b);
  out[AXIS_INDEX[axes[2]]] = wrapDeg(c);
  return out;
}

// --- Quaternion [x,y,z,w] --------------------------------------------------
export function quatNormalize(q) {
  if (!Array.isArray(q) || q.length !== 4 || !q.every(Number.isFinite)) {
    throw new Error('quatNormalize: quat phai la [x,y,z,w] huu han');
  }
  const l = Math.hypot(q[0], q[1], q[2], q[3]);
  if (l < 1e-12) throw new Error('quatNormalize: quat 0 khong chuan hoa duoc');
  return q.map((v) => v / l);
}
export function quatMultiply(a, b) {
  const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}
export function axisAngleToQuat(axis, angleDeg) {
  if (!isVec3(axis)) throw new Error('axisAngleToQuat: axis phai la [x,y,z]');
  const l = Math.hypot(axis[0], axis[1], axis[2]);
  if (l < 1e-12) throw new Error('axisAngleToQuat: axis 0');
  const half = (angleDeg * DEG) / 2;
  const s = Math.sin(half) / l;
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(half)];
}
export function quatToAxisAngle(quat) {
  const q = quatNormalize(quat);
  const w = clamp(q[3], -1, 1);
  const angleDeg = 2 * Math.acos(w) * RAD;
  const s = Math.sqrt(Math.max(0, 1 - w * w));
  if (s < 1e-9) return { axis: [1, 0, 0], angleDeg: 0 };
  return { axis: [q[0] / s, q[1] / s, q[2] / s], angleDeg };
}
export function quatToMat(q) {
  const [x, y, z, w] = quatNormalize(q);
  const xx = x * x, yy = y * y, zz = z * z;
  const xy = x * y, xz = x * z, yz = y * z;
  const wx = w * x, wy = w * y, wz = w * z;
  return [
    [1 - 2 * (yy + zz), 2 * (xy - wz), 2 * (xz + wy)],
    [2 * (xy + wz), 1 - 2 * (xx + zz), 2 * (yz - wx)],
    [2 * (xz - wy), 2 * (yz + wx), 1 - 2 * (xx + yy)],
  ];
}
export function matToQuat(m) {
  const tr = m[0][0] + m[1][1] + m[2][2];
  let x, y, z, w;
  if (tr > 0) {
    const s = Math.sqrt(tr + 1) * 2;
    w = 0.25 * s;
    x = (m[2][1] - m[1][2]) / s;
    y = (m[0][2] - m[2][0]) / s;
    z = (m[1][0] - m[0][1]) / s;
  } else if (m[0][0] > m[1][1] && m[0][0] > m[2][2]) {
    const s = Math.sqrt(1 + m[0][0] - m[1][1] - m[2][2]) * 2;
    w = (m[2][1] - m[1][2]) / s;
    x = 0.25 * s;
    y = (m[0][1] + m[1][0]) / s;
    z = (m[0][2] + m[2][0]) / s;
  } else if (m[1][1] > m[2][2]) {
    const s = Math.sqrt(1 + m[1][1] - m[0][0] - m[2][2]) * 2;
    w = (m[0][2] - m[2][0]) / s;
    x = (m[0][1] + m[1][0]) / s;
    y = 0.25 * s;
    z = (m[1][2] + m[2][1]) / s;
  } else {
    const s = Math.sqrt(1 + m[2][2] - m[0][0] - m[1][1]) * 2;
    w = (m[1][0] - m[0][1]) / s;
    x = (m[0][2] + m[2][0]) / s;
    y = (m[1][2] + m[2][1]) / s;
    z = 0.25 * s;
  }
  return quatNormalize([x, y, z, w]);
}
export function eulerToQuat(eulerDeg, order = 'XYZ') {
  return matToQuat(eulerToMat(eulerDeg, order));
}
export function quatToEulerDeg(quat, order = 'XYZ') {
  return matToEulerDeg(quatToMat(quat), order);
}
export function quatSlerp(qa, qb, t) {
  let a = quatNormalize(qa), b = quatNormalize(qb);
  let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  if (dot < 0) { b = b.map((v) => -v); dot = -dot; }
  if (dot > 0.9995) {
    const out = a.map((v, i) => v + (b[i] - v) * t);
    return quatNormalize(out);
  }
  const theta = Math.acos(clamp(dot, -1, 1));
  const sinT = Math.sin(theta);
  const wa = Math.sin((1 - t) * theta) / sinT;
  const wb = Math.sin(t * theta) / sinT;
  return a.map((v, i) => v * wa + b[i] * wb);
}

/**
 * rotationContinuity(rotations) — unwrap chuoi Euler theo tung truc de
 * tranh nhay 360 do (vd 179 -> -179 thanh 179 -> 181). Tra chuoi moi.
 */
export function rotationContinuity(rotations) {
  if (!Array.isArray(rotations) || rotations.length === 0) {
    throw new Error('rotationContinuity: rotations phai la mang khong rong');
  }
  const out = rotations.map((r) => {
    if (!isVec3(r)) throw new Error('rotationContinuity: moi phan tu phai la [rx,ry,rz] do');
    return [...r];
  });
  for (let i = 1; i < out.length; i++) {
    for (let k = 0; k < 3; k++) {
      let d = out[i][k] - out[i - 1][k];
      while (d > 180) { out[i][k] -= 360; d -= 360; }
      while (d < -180) { out[i][k] += 360; d += 360; }
    }
  }
  return out;
}

/**
 * gimbalCheckEuler(eulerDeg, order='XYZ') — goc truc giua + canh bao.
 * Tra {eulerDeg, order, middleAxis, middleDeg, nearGimbal, marginDeg, warning}
 *   nearGimbal khi |middleDeg| > 80; marginDeg = 90 - |middleDeg|.
 */
export function gimbalCheckEuler(eulerDeg, order = 'XYZ') {
  checkOrder(order, 'gimbalCheckEuler');
  if (!isVec3(eulerDeg)) throw new Error('gimbalCheckEuler: eulerDeg phai la [rx,ry,rz] do');
  const midAxis = order[1].toLowerCase();
  const middleDeg = eulerDeg[AXIS_INDEX[midAxis]];
  const marginDeg = 90 - Math.abs(middleDeg);
  const nearGimbal = Math.abs(middleDeg) > 80;
  return {
    eulerDeg: [...eulerDeg], order, middleAxis: midAxis, middleDeg,
    nearGimbal, marginDeg: +marginDeg.toFixed(2),
    warning: nearGimbal
      ? `gan gimbal lock: truc ${midAxis} = ${middleDeg.toFixed(1)} do (cach 90 do chi ${marginDeg.toFixed(1)} do)`
      : null,
  };
}

/**
 * gimbalVisualization(pose, order='XYZ') — quet pose map (hoac 1 Euler don),
 * tra {bones:[{bone, ...gimbalCheckEuler}], worst, nearGimbalCount}.
 */
export function gimbalVisualization(pose, order = 'XYZ') {
  let entries;
  if (isVec3(pose)) entries = [['bone', pose]];
  else {
    checkPose(pose, 'gimbalVisualization');
    entries = Object.entries(pose).map(([name, e]) => [name, rotOf(e)]);
  }
  const bones = entries.map(([bone, rot]) => ({ bone, ...gimbalCheckEuler(rot, order) }));
  const worst = bones.reduce((acc, b) => (b.marginDeg < acc.marginDeg ? b : acc), bones[0]);
  return { bones, worst, nearGimbalCount: bones.filter((b) => b.nearGimbal).length };
}

// ===========================================================================
// FK CHAIN
// ===========================================================================

function boneMapOf(profile) {
  const map = {};
  for (const b of profile.bones || []) map[b.name] = b;
  return map;
}
function childrenOf(profile, name) {
  return (profile.bones || []).filter((b) => b.parent === name).map((b) => b.name);
}
function subtreeOf(profile, name) {
  const acc = [];
  for (const c of childrenOf(profile, name)) { acc.push(c, ...subtreeOf(profile, c)); }
  return acc;
}
function dist3(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }

const CONTROL_SHAPE_DEFAULTS = [
  [/^(shoulder|hip)/i, { type: 'sphere', color: '#e8a33d', scale: 1.2 }],
  [/^upper(Arm|Leg)/i, { type: 'circle', color: '#4da3ff', scale: 1.0 }],
  [/^lower(Arm|Leg)/i, { type: 'square', color: '#4dd0a3', scale: 0.9 }],
  [/^(hand|foot)/i, { type: 'arrow', color: '#ff6b6b', scale: 0.8 }],
  [/^(head|neck)/i, { type: 'sphere', color: '#c792ea', scale: 1.0 }],
  [/^(spine|chest)/i, { type: 'square', color: '#ffd166', scale: 1.1 }],
  [/^tail/i, { type: 'circle', color: '#8d99ae', scale: 0.8 }],
  [/^(wing|horn|ear)/i, { type: 'cross', color: '#8d99ae', scale: 0.8 }],
];
const CONTROL_SHAPE_TYPES = ['circle', 'square', 'sphere', 'arrow', 'cross'];

/**
 * fkControlShape(boneName, opts={}) — du lieu shape cho 1 control FK
 * (thuan, KHONG ve three): {bone, type, color, scale, visible}.
 * Mac dinh theo vai tro xuong; opts ghi de {type,color,scale,visible}.
 */
export function fkControlShape(boneName, opts = {}) {
  if (typeof boneName !== 'string' || !boneName) {
    throw new Error('fkControlShape: boneName phai la chuoi khong rong');
  }
  let base = { type: 'circle', color: '#9aa5b1', scale: 1.0 };
  for (const [re, shape] of CONTROL_SHAPE_DEFAULTS) {
    if (re.test(boneName)) { base = { ...shape }; break; }
  }
  if (opts.type !== undefined) {
    if (!CONTROL_SHAPE_TYPES.includes(opts.type)) {
      throw new Error(`fkControlShape: type phai la 1 trong ${CONTROL_SHAPE_TYPES.join('/')}`);
    }
    base.type = opts.type;
  }
  if (opts.color !== undefined) base.color = opts.color;
  if (opts.scale !== undefined) {
    if (!Number.isFinite(opts.scale) || opts.scale <= 0) throw new Error('fkControlShape: scale phai > 0');
    base.scale = opts.scale;
  }
  return { bone: boneName, ...base, visible: opts.visible !== undefined ? !!opts.visible : true };
}

/**
 * buildFkChain(profile, chainName) — chain FK tu profile.ikChains[chainName]
 * (vd 'arm_L': root/mid/end/effector) hoac tu ten xuong goc (di xuong theo
 * con dau tien cho toi la). Tra {name, bones, root, end, effector, pole,
 * lengths, weights, controls:[{bone, shape, weight, visible}]}.
 */
export function buildFkChain(profile, chainName) {
  if (!profile || !Array.isArray(profile.bones)) {
    throw new Error('buildFkChain: profile can co bones[]');
  }
  const byName = boneMapOf(profile);
  let bones = [];
  let pole = null;
  const def = profile.ikChains && profile.ikChains[chainName];
  if (def) {
    bones = [def.root, def.mid, def.end, def.effector].filter(Boolean);
    bones = [...new Set(bones)];
    pole = Array.isArray(def.pole) ? [...def.pole] : null;
  } else if (byName[chainName]) {
    bones = [chainName];
    let cur = chainName;
    while (childrenOf(profile, cur).length > 0) {
      cur = childrenOf(profile, cur)[0];
      bones.push(cur);
    }
  } else {
    throw new Error(`buildFkChain: khong co chain '${chainName}' trong profile.ikChains va khong phai ten xuong`);
  }
  const lengths = [];
  for (let i = 0; i < bones.length - 1; i++) {
    const a = byName[bones[i]], b = byName[bones[i + 1]];
    // Do dai doan = lengthM cua xuong dau doan (profile luu pos la OFFSET
    // tuong doi so voi parent, nen khoang cach giua 2 pos khong phai do dai
    // doan); fallback khoang cach pos neu thieu lengthM.
    let d = (a && Number.isFinite(a.lengthM) && a.lengthM > 0) ? a.lengthM : 0;
    if (!(d > 1e-9) && a && b && isVec3(a.pos) && isVec3(b.pos)) d = dist3(a.pos, b.pos);
    if (!(d > 1e-9)) d = 0.3;
    lengths.push(+d.toFixed(5));
  }
  const weights = {};
  for (const b of bones) weights[b] = 1;
  return {
    name: chainName,
    bones: [...bones],
    root: bones[0],
    end: bones[bones.length - 1],
    effector: bones[bones.length - 1],
    pole,
    lengths,
    weights,
    controls: bones.map((b) => ({ bone: b, shape: fkControlShape(b), weight: 1, visible: true })),
  };
}

/** duplicateFkChain(chain, suffix='_copy') — copy chain, doi ten chain (xuong dung chung). */
export function duplicateFkChain(chain, suffix = '_copy') {
  if (!chain || !Array.isArray(chain.bones)) throw new Error('duplicateFkChain: chain can co bones[]');
  const out = deepCopy(chain);
  out.name = `${chain.name}${suffix}`;
  return out;
}

/** mirrorFkChain(chain, profile=null) — doi _L<->_R; pole doi dau x; xuong khong co doi tac thi giu nguyen. */
export function mirrorFkChain(chain, profile = null) {
  if (!chain || !Array.isArray(chain.bones)) throw new Error('mirrorFkChain: chain can co bones[]');
  const byName = profile ? boneMapOf(profile) : null;
  const mirrorName = (n) => {
    let m = n;
    if (n.endsWith('_L')) m = n.slice(0, -2) + '_R';
    else if (n.endsWith('_R')) m = n.slice(0, -2) + '_L';
    if (byName && !byName[m]) return n;
    return m;
  };
  const remap = (obj) => {
    if (!obj) return obj;
    const out = {};
    for (const [k, v] of Object.entries(obj)) out[mirrorName(k)] = deepCopy(v);
    return out;
  };
  const out = deepCopy(chain);
  out.name = `mirror_${chain.name}`;
  out.bones = chain.bones.map(mirrorName);
  out.root = mirrorName(chain.root);
  out.end = mirrorName(chain.end);
  out.effector = mirrorName(chain.effector);
  if (Array.isArray(chain.pole)) out.pole = [-chain.pole[0], chain.pole[1], chain.pole[2]];
  out.weights = remap(chain.weights);
  out.controls = (chain.controls || []).map((c) => ({ ...deepCopy(c), bone: mirrorName(c.bone) }));
  return out;
}

/** reorderFkChain(chain, newOrder) — sap lai thu tu xuong; newOrder phai chua dung tap xuong. */
export function reorderFkChain(chain, newOrder) {
  if (!chain || !Array.isArray(chain.bones)) throw new Error('reorderFkChain: chain can co bones[]');
  if (!Array.isArray(newOrder) || newOrder.length !== chain.bones.length
    || new Set(newOrder).size !== newOrder.length
    || !newOrder.every((b) => chain.bones.includes(b))) {
    throw new Error('reorderFkChain: newOrder phai la hoan vi cua chain.bones');
  }
  const out = deepCopy(chain);
  out.bones = [...newOrder];
  out.root = newOrder[0];
  out.end = newOrder[newOrder.length - 1];
  out.effector = newOrder[newOrder.length - 1];
  const ctrlByBone = {};
  for (const c of chain.controls || []) ctrlByBone[c.bone] = c;
  out.controls = newOrder.map((b) => deepCopy(ctrlByBone[b] || { bone: b, shape: fkControlShape(b), weight: 1, visible: true }));
  return out;
}

/**
 * fkChainWeight(chain, weights) — gan trong so chain: weights la so (ap cho
 * moi xuong) hoac {bone: w}. Tra chain copy co weights/controls cap nhat.
 */
export function fkChainWeight(chain, weights) {
  if (!chain || !Array.isArray(chain.bones)) throw new Error('fkChainWeight: chain can co bones[]');
  const out = deepCopy(chain);
  out.weights = { ...(chain.weights || {}) };
  const setW = (bone, w) => {
    if (!Number.isFinite(w) || w < 0 || w > 1) throw new Error(`fkChainWeight: weight cua '${bone}' phai trong [0,1]`);
    out.weights[bone] = w;
    const c = out.controls.find((x) => x.bone === bone);
    if (c) c.weight = w;
  };
  if (typeof weights === 'number') {
    for (const b of out.bones) setW(b, weights);
  } else if (weights && typeof weights === 'object') {
    for (const [b, w] of Object.entries(weights)) {
      if (!out.bones.includes(b)) throw new Error(`fkChainWeight: xuong '${b}' khong co trong chain`);
      setW(b, w);
    }
  } else {
    throw new Error('fkChainWeight: weights phai la so hoac {bone: weight}');
  }
  return out;
}

/** fkMultiSelect(pose, boneNames) — chon nhieu xuong: {bones, entries}. */
export function fkMultiSelect(pose, boneNames) {
  checkPose(pose, 'fkMultiSelect');
  if (!Array.isArray(boneNames) || boneNames.length === 0) {
    throw new Error('fkMultiSelect: boneNames phai la mang khong rong');
  }
  const bones = [];
  const entries = {};
  for (const b of boneNames) {
    if (!pose[b]) throw new Error(`fkMultiSelect: pose khong co xuong '${b}'`);
    bones.push(b);
    entries[b] = deepCopy(pose[b]);
  }
  return { bones, entries };
}

/**
 * fkBatchRotate(pose, boneNames, eulerDeg, opts={weights, locks}) — cong
 * eulerDeg (nhan weights[bone] neu co) vao tung xuong; truc bi lock thi bo qua.
 */
export function fkBatchRotate(pose, boneNames, eulerDeg, opts = {}) {
  checkPose(pose, 'fkBatchRotate');
  if (!isVec3(eulerDeg)) throw new Error('fkBatchRotate: eulerDeg phai la [rx,ry,rz] do');
  const out = deepCopy(pose);
  const weights = opts.weights || {};
  const locks = opts.locks || {};
  for (const b of boneNames || []) {
    if (!out[b]) throw new Error(`fkBatchRotate: pose khong co xuong '${b}'`);
    const w = weights[b] !== undefined ? weights[b] : 1;
    if (!Number.isFinite(w)) throw new Error(`fkBatchRotate: weight cua '${b}' phai la so`);
    const cur = rotOf(out[b]);
    const lk = locks[b] || {};
    out[b].rotDeg = [0, 1, 2].map((i) => {
      const axis = ['x', 'y', 'z'][i];
      if (lk[axis]) return cur[i];
      return wrapDeg(cur[i] + eulerDeg[i] * w);
    });
  }
  return out;
}

/**
 * fkBatchTransform(pose, boneNames, transform, opts={weights, locks}) —
 * transform {rotDeg?, pos?, scale?}: cong rotDeg, cong pos, nhan scale
 * (scale mac dinh [1,1,1], luu vao entry.scale). Tra pose moi.
 */
export function fkBatchTransform(pose, boneNames, transform = {}, opts = {}) {
  checkPose(pose, 'fkBatchTransform');
  const out = deepCopy(pose);
  const weights = opts.weights || {};
  const locks = opts.locks || {};
  for (const b of boneNames || []) {
    if (!out[b]) throw new Error(`fkBatchTransform: pose khong co xuong '${b}'`);
    const w = weights[b] !== undefined ? weights[b] : 1;
    const lk = locks[b] || {};
    if (transform.rotDeg) {
      if (!isVec3(transform.rotDeg)) throw new Error('fkBatchTransform: transform.rotDeg phai la [rx,ry,rz]');
      const cur = rotOf(out[b]);
      out[b].rotDeg = [0, 1, 2].map((i) => {
        const axis = ['x', 'y', 'z'][i];
        if (lk[axis]) return cur[i];
        return wrapDeg(cur[i] + transform.rotDeg[i] * w);
      });
    }
    if (transform.pos) {
      if (!isVec3(transform.pos)) throw new Error('fkBatchTransform: transform.pos phai la [x,y,z]');
      const cur = posOf(out[b]);
      out[b].pos = [0, 1, 2].map((i) => cur[i] + transform.pos[i] * w);
    }
    if (transform.scale) {
      if (!isVec3(transform.scale)) throw new Error('fkBatchTransform: transform.scale phai la [sx,sy,sz]');
      const cur = Array.isArray(out[b].scale) && out[b].scale.length === 3 ? out[b].scale : [1, 1, 1];
      out[b].scale = [0, 1, 2].map((i) => cur[i] * (1 + (transform.scale[i] - 1) * w));
    }
  }
  return out;
}

/**
 * fkTransformLimits(pose, profile, opts={twistLimitDeg:15}) — kep Euler theo
 * hinge limit cua profile: xuong co hingeAxis thi kep truc do vao
 * [minDeg,maxDeg] va kep do lech truc phu (twist) <= twistLimitDeg;
 * xuong khong hinge thi kep moi truc vao [minDeg,maxDeg] cua bone.
 * Tra {pose, clamped:[{bone, axis, from, to, kind}]}.
 */
export function fkTransformLimits(pose, profile, opts = {}) {
  checkPose(pose, 'fkTransformLimits');
  if (!profile || !Array.isArray(profile.bones)) {
    throw new Error('fkTransformLimits: profile can co bones[]');
  }
  const twistLimitDeg = opts.twistLimitDeg !== undefined ? opts.twistLimitDeg : 15;
  const byName = boneMapOf(profile);
  const out = deepCopy(pose);
  const clamped = [];
  for (const [name, entry] of Object.entries(out)) {
    const bone = byName[name];
    if (!bone) continue;
    const rot = rotOf(entry);
    const next = [...rot];
    if (bone.hingeAxis) {
      const idx = AXIS_INDEX[bone.hingeAxis];
      const lo = Number.isFinite(bone.minDeg) ? bone.minDeg : -180;
      const hi = Number.isFinite(bone.maxDeg) ? bone.maxDeg : 180;
      if (next[idx] < lo || next[idx] > hi) {
        clamped.push({ bone: name, axis: bone.hingeAxis, from: next[idx], to: clamp(next[idx], lo, hi), kind: 'hinge-limit' });
        next[idx] = clamp(next[idx], lo, hi);
      }
      // Twist: do lech 2 truc phu — kep theo ti le de giu huong.
      const offIdx = [0, 1, 2].filter((i) => i !== idx);
      const offMag = Math.hypot(next[offIdx[0]], next[offIdx[1]]);
      if (offMag > twistLimitDeg) {
        const s = twistLimitDeg / offMag;
        for (const i of offIdx) {
          if (next[i] !== rot[i]) {
            clamped.push({ bone: name, axis: ['x', 'y', 'z'][i], from: rot[i], to: +(rot[i] * s).toFixed(4), kind: 'twist' });
          }
          next[i] = rot[i] * s;
        }
      }
    } else {
      const lo = Number.isFinite(bone.minDeg) ? bone.minDeg : -180;
      const hi = Number.isFinite(bone.maxDeg) ? bone.maxDeg : 180;
      for (let i = 0; i < 3; i++) {
        if (next[i] < lo || next[i] > hi) {
          clamped.push({ bone: name, axis: ['x', 'y', 'z'][i], from: next[i], to: clamp(next[i], lo, hi), kind: 'limit' });
          next[i] = clamp(next[i], lo, hi);
        }
      }
    }
    out[name].rotDeg = next.map((v) => wrapDeg(v));
  }
  return { pose: out, clamped };
}

/**
 * fkIsolateBone(pose, bone, profile=null) — chi giu xuong + cay con, cac
 * xuong khac ve rot 0 (pos giu nguyen). Tra {pose, isolated, hidden}.
 */
export function fkIsolateBone(pose, bone, profile = null) {
  checkPose(pose, 'fkIsolateBone');
  if (!pose[bone]) throw new Error(`fkIsolateBone: pose khong co xuong '${bone}'`);
  const keep = new Set([bone]);
  if (profile && Array.isArray(profile.bones)) {
    for (const d of subtreeOf(profile, bone)) keep.add(d);
  }
  const out = deepCopy(pose);
  const isolated = [], hidden = [];
  for (const name of Object.keys(out)) {
    if (keep.has(name)) isolated.push(name);
    else { out[name].rotDeg = [0, 0, 0]; hidden.push(name); }
  }
  return { pose: out, isolated, hidden };
}

/**
 * fkLockBone(locks, bone, axes) — tao/cap nhat bang lock {bone:{x,y,z}}.
 * axes: ['x','y','z'] hoac 'all' hoac [] (mo lock). Tra locks moi (khong mutate).
 * fkApplyLocks(pose, locks, attemptedPose) — ap attemptedPose len pose nhung
 * giu nguyen cac truc da lock theo pose goc. Tra pose moi.
 */
export function fkLockBone(locks, bone, axes) {
  if (typeof bone !== 'string' || !bone) throw new Error('fkLockBone: bone phai la chuoi khong rong');
  const out = deepCopy(locks || {});
  const list = axes === 'all' ? ['x', 'y', 'z'] : axes;
  if (!Array.isArray(list) || !list.every((a) => ['x', 'y', 'z'].includes(a))) {
    throw new Error("fkLockBone: axes phai la ['x'|'y'|'z']... hoac 'all'");
  }
  out[bone] = { x: list.includes('x'), y: list.includes('y'), z: list.includes('z') };
  return out;
}
export function fkApplyLocks(pose, locks, attemptedPose) {
  checkPose(pose, 'fkApplyLocks');
  checkPose(attemptedPose, 'fkApplyLocks');
  const out = deepCopy(attemptedPose);
  for (const [bone, lk] of Object.entries(locks || {})) {
    if (!pose[bone] || !out[bone]) continue;
    const orig = rotOf(pose[bone]);
    const next = rotOf(out[bone]);
    out[bone].rotDeg = [0, 1, 2].map((i) => (lk[['x', 'y', 'z'][i]] ? orig[i] : next[i]));
  }
  return out;
}

/**
 * fkFilterBones(profile, filter) — loc xuong theo:
 *   string: chuoi con (khong phan biet hoa/thuong) hoac regex '/.../';
 *   function(bone)->bool; object {side, hinge, parent, nameContains}.
 * Tra [ten xuong...] theo thu tu profile.
 */
export function fkFilterBones(profile, filter) {
  if (!profile || !Array.isArray(profile.bones)) {
    throw new Error('fkFilterBones: profile can co bones[]');
  }
  const bones = profile.bones;
  if (typeof filter === 'function') return bones.filter(filter).map((b) => b.name);
  if (typeof filter === 'string') {
    if (filter.startsWith('/') && filter.endsWith('/')) {
      const re = new RegExp(filter.slice(1, -1), 'i');
      return bones.filter((b) => re.test(b.name)).map((b) => b.name);
    }
    const q = filter.toLowerCase();
    return bones.filter((b) => b.name.toLowerCase().includes(q)).map((b) => b.name);
  }
  if (filter && typeof filter === 'object') {
    return bones.filter((b) => {
      if (filter.side && b.side !== filter.side) return false;
      if (filter.hinge !== undefined && (b.hingeAxis || null) !== (filter.hinge || null)) return false;
      if (filter.parent !== undefined && b.parent !== filter.parent) return false;
      if (filter.nameContains && !b.name.toLowerCase().includes(String(filter.nameContains).toLowerCase())) return false;
      return true;
    }).map((b) => b.name);
  }
  throw new Error('fkFilterBones: filter phai la string | function | object');
}

/** fkControlVisibility(visibility, bone, visible) — bang hien/an control, tra map moi. */
export function fkControlVisibility(visibility, bone, visible) {
  if (typeof bone !== 'string' || !bone) throw new Error('fkControlVisibility: bone phai la chuoi khong rong');
  const out = { ...(visibility || {}) };
  out[bone] = !!visible;
  return out;
}

// ===========================================================================
// FK RECORD / BAKE / SMOOTH / RETARGET / COMPARE / VALIDATE
// ===========================================================================

function checkClip(clip, fn) {
  if (!clip || typeof clip !== 'object' || !clip.tracks || typeof clip.tracks !== 'object') {
    throw new Error(`${fn}: clip phai la clip thuan {name, duration, fps, tracks}`);
  }
}

/**
 * fkRecordKey(clip, t, pose) — ghi key pose tai thoi gian t (s) vao clip
 * thuan (chen/sua theo thu tu times cua tung track). Tra clip moi.
 * Luu y: chi track co trong pose moi duoc chen key; bake sau de dong deu.
 */
export function fkRecordKey(clip, t, pose) {
  checkClip(clip, 'fkRecordKey');
  checkPose(pose, 'fkRecordKey');
  if (!Number.isFinite(t) || t < 0 || t > clip.duration) {
    throw new Error(`fkRecordKey: t phai trong [0, ${clip.duration}]`);
  }
  const out = deepCopy(clip);
  for (const [bone, entry] of Object.entries(pose)) {
    if (!out.tracks[bone]) {
      out.tracks[bone] = { times: [], rotationsDeg: [] };
    }
    const tr = out.tracks[bone];
    const rot = rotOf(entry);
    const pos = isVec3(entry.pos) ? [...entry.pos] : null;
    let idx = tr.times.findIndex((x) => Math.abs(x - t) < 1e-9);
    if (idx >= 0) {
      tr.rotationsDeg[idx] = rot;
      if (pos && tr.positions) tr.positions[idx] = pos;
    } else {
      idx = tr.times.findIndex((x) => x > t);
      if (idx < 0) {
        tr.times.push(t);
        tr.rotationsDeg.push(rot);
        if (pos) {
          if (!tr.positions) tr.positions = tr.rotationsDeg.map(() => [...pos]);
          else tr.positions.push(pos);
        }
      } else {
        tr.times.splice(idx, 0, t);
        tr.rotationsDeg.splice(idx, 0, rot);
        if (pos) {
          if (!tr.positions) tr.positions = tr.rotationsDeg.map(() => [...pos]);
          else tr.positions.splice(idx, 0, pos);
        }
      }
    }
  }
  return out;
}

function sampleKeysAt(keys, t) {
  // keys: [{t, pose}] da sap xep; noi suy tuyen tinh Euler (duong ngan nhat).
  if (t <= keys[0].t) return deepCopy(keys[0].pose);
  if (t >= keys[keys.length - 1].t) return deepCopy(keys[keys.length - 1].pose);
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1].t < t) i++;
  const a = keys[i], b = keys[i + 1];
  const u = (t - a.t) / (b.t - a.t);
  const out = {};
  const names = new Set([...Object.keys(a.pose), ...Object.keys(b.pose)]);
  for (const name of names) {
    const ea = a.pose[name], eb = b.pose[name];
    if (!ea) { out[name] = deepCopy(eb); continue; }
    if (!eb) { out[name] = deepCopy(ea); continue; }
    const entry = { rotDeg: [0, 1, 2].map((k) => wrapDeg(lerpAngleDeg(rotOf(ea)[k], rotOf(eb)[k], u))) };
    if (ea.pos || eb.pos) {
      const pa = posOf(ea), pb = posOf(eb);
      entry.pos = [0, 1, 2].map((k) => pa[k] + (pb[k] - pa[k]) * u);
    }
    out[name] = entry;
  }
  return out;
}

/**
 * fkBakeAnimation(keys, opts={fps:30, duration, name:'Baked'}) — bake danh
 * sach key {t, pose} thanh clip thuan: so mau = round(duration*fps)+1,
 * noi suy tuyen tinh giua cac key. Tra clip {name, duration, fps,
 * procedural:true, tracks}.
 */
export function fkBakeAnimation(keys, opts = {}) {
  if (!Array.isArray(keys) || keys.length === 0) {
    throw new Error('fkBakeAnimation: keys phai la mang [{t, pose}] khong rong');
  }
  const fps = opts.fps !== undefined ? opts.fps : 30;
  if (!Number.isFinite(fps) || fps <= 0) throw new Error('fkBakeAnimation: fps phai > 0');
  const sorted = [...keys].sort((a, b) => a.t - b.t);
  for (const k of sorted) {
    if (!Number.isFinite(k.t) || k.t < 0) throw new Error('fkBakeAnimation: moi key can t >= 0');
    checkPose(k.pose, 'fkBakeAnimation');
  }
  const duration = opts.duration !== undefined ? opts.duration : sorted[sorted.length - 1].t;
  if (!Number.isFinite(duration) || duration <= 0) throw new Error('fkBakeAnimation: duration phai > 0');
  const n = Math.round(duration * fps) + 1;
  const times = [];
  for (let i = 0; i < n; i++) times.push(i / fps);
  times[n - 1] = duration;
  const boneNames = [...new Set(sorted.flatMap((k) => Object.keys(k.pose)))];
  const tracks = {};
  for (const bone of boneNames) {
    const rotationsDeg = [];
    const positions = [];
    let hasPos = false;
    for (const t of times) {
      const pose = sampleKeysAt(sorted, t);
      rotationsDeg.push(rotOf(pose[bone]));
      if (pose[bone] && pose[bone].pos) { hasPos = true; positions.push([...pose[bone].pos]); }
      else positions.push([0, 0, 0]);
    }
    const tr = { times: [...times], rotationsDeg };
    if (hasPos) tr.positions = positions;
    tracks[bone] = tr;
  }
  return { name: opts.name || 'Baked', duration, fps, procedural: true, tracks };
}

// Catmull-Rom: diem tren doan p0..p3 tai t (tu viet, y tuong module 18).
export function fkCatmullRomPoint(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
    + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}
function smoothVecSeries(values, strength, passes) {
  const n = values.length;
  if (n < 3 || !(strength > 0)) return values.map((v) => [...v]);
  let cur = values.map((v) => [...v]);
  for (let pass = 0; pass < passes; pass++) {
    const sm = cur.map((v) => [...v]);
    for (let i = 1; i < n - 1; i++) {
      for (let k = 0; k < 3; k++) {
        let v;
        if (i >= 2 && i <= n - 3) {
          v = -0.03125 * cur[i - 2][k] + 0.25 * cur[i - 1][k] + 0.5625 * cur[i][k]
            + 0.25 * cur[i + 1][k] - 0.03125 * cur[i + 2][k];
        } else {
          v = 0.25 * cur[i - 1][k] + 0.5 * cur[i][k] + 0.25 * cur[i + 1][k];
        }
        sm[i][k] = v;
      }
    }
    if (strength >= 1) cur = sm;
    else {
      cur = cur.map((row, i) => {
        if (i === 0 || i === n - 1) return [...row];
        return row.map((c, k) => c + (sm[i][k] - c) * strength);
      });
    }
  }
  return cur;
}

/**
 * fkSmoothMotion(clip, opts={strength:1, passes:1}) — lam muot Catmull-Rom
 * tung track cua clip thuan (unwrap Euler truoc de tranh nhay 360, giu
 * nguyen key dau/cuoi). Tra clip moi.
 */
export function fkSmoothMotion(clip, opts = {}) {
  checkClip(clip, 'fkSmoothMotion');
  const strength = opts.strength !== undefined ? opts.strength : 1;
  const passes = opts.passes !== undefined ? opts.passes : 1;
  const out = deepCopy(clip);
  for (const tr of Object.values(out.tracks)) {
    const unwrapped = rotationContinuity(tr.rotationsDeg);
    const smoothed = smoothVecSeries(unwrapped, strength, passes);
    tr.rotationsDeg = smoothed.map((r) => r.map((v) => +wrapDeg(v).toFixed(4)));
    if (tr.positions) {
      tr.positions = smoothVecSeries(tr.positions, strength, passes)
        .map((p) => p.map((v) => +v.toFixed(5)));
    }
  }
  return out;
}

/**
 * fkRetargetPose(pose, sourceProfile, targetProfile, boneMap=null) — doi
 * pose sang profile khac qua bone map. boneMap: {map:{src:dst}} (kieu
 * module 19) hoac {src:dst} don; mac dinh map theo ten giong nhau.
 * Chi rotDeg duoc copy (khong scale goc); pos scale theo ti le chieu cao.
 */
export function fkRetargetPose(pose, sourceProfile, targetProfile, boneMap = null) {
  checkPose(pose, 'fkRetargetPose');
  if (!sourceProfile || !targetProfile) {
    throw new Error('fkRetargetPose: can sourceProfile va targetProfile');
  }
  const plain = (boneMap && boneMap.map) ? boneMap.map : (boneMap || {});
  const targetBones = new Set((targetProfile.bones || []).map((b) => b.name));
  const s = (targetProfile.heightM && sourceProfile.heightM)
    ? targetProfile.heightM / sourceProfile.heightM : 1;
  const out = {};
  for (const [srcName, entry] of Object.entries(pose)) {
    const dstName = plain[srcName] || srcName;
    if (!targetBones.has(dstName)) continue;
    const next = { rotDeg: rotOf(entry) };
    if (isVec3(entry.pos)) next.pos = entry.pos.map((v) => +(v * s).toFixed(5));
    if (Array.isArray(entry.scale)) next.scale = [...entry.scale];
    out[dstName] = next;
  }
  return out;
}

/**
 * fkComparePose(poseA, poseB) — so 2 pose: do lech xoay theo ma tran
 * (khong so Euler tho). Tra {maxDevDeg, meanDevDeg, bonesCompared,
 * diffs:[{bone, devDeg, axes:[dx,dy,dz]}]} sap theo devDeg giam dan.
 */
export function fkComparePose(poseA, poseB) {
  checkPose(poseA, 'fkComparePose');
  checkPose(poseB, 'fkComparePose');
  const diffs = [];
  const names = new Set([...Object.keys(poseA), ...Object.keys(poseB)]);
  for (const name of names) {
    const ra = rotOf(poseA[name]), rb = rotOf(poseB[name]);
    const devDeg = rotationDeviationDeg(eulerToMat(ra), eulerToMat(rb));
    diffs.push({
      bone: name,
      devDeg: +devDeg.toFixed(4),
      axes: [0, 1, 2].map((i) => +wrapDeg(rb[i] - ra[i]).toFixed(2)),
    });
  }
  diffs.sort((a, b) => b.devDeg - a.devDeg);
  const maxDevDeg = diffs.length ? diffs[0].devDeg : 0;
  const meanDevDeg = diffs.length
    ? +(diffs.reduce((s, d) => s + d.devDeg, 0) / diffs.length).toFixed(4) : 0;
  return { maxDevDeg, meanDevDeg, bonesCompared: diffs.length, diffs };
}

/**
 * fkValidatePose(pose, profile, opts={twistLimitDeg:15, gimbalWarnDeg:80}) —
 * kiem pose theo hinge limit cua profile: truc hinge vuot [min,max],
 * twist (do lech truc phu) > 15 do, xuong khong hinge vuot [min,max],
 * gimbal gan ke (canh bao, khong fail). Tra {ok, flags, maxDeviationDeg,
 * checkedBones, gimbalWarnings:[{bone, middleDeg, warning}]}.
 */
export function fkValidatePose(pose, profile, opts = {}) {
  checkPose(pose, 'fkValidatePose');
  if (!profile || !Array.isArray(profile.bones)) {
    throw new Error('fkValidatePose: profile can co bones[]');
  }
  const twistLimitDeg = opts.twistLimitDeg !== undefined ? opts.twistLimitDeg : 15;
  const gimbalWarnDeg = opts.gimbalWarnDeg !== undefined ? opts.gimbalWarnDeg : 80;
  const byName = boneMapOf(profile);
  const flags = [];
  const gimbalWarnings = [];
  let maxDeviationDeg = 0;
  let checkedBones = 0;
  for (const [name, entry] of Object.entries(pose)) {
    const bone = byName[name];
    if (!bone) continue;
    checkedBones++;
    const rot = rotOf(entry);
    const lo = Number.isFinite(bone.minDeg) ? bone.minDeg : -180;
    const hi = Number.isFinite(bone.maxDeg) ? bone.maxDeg : 180;
    if (bone.hingeAxis) {
      const idx = AXIS_INDEX[bone.hingeAxis];
      if (rot[idx] < lo || rot[idx] > hi) {
        const over = rot[idx] < lo ? lo - rot[idx] : rot[idx] - hi;
        flags.push({ bone: name, kind: 'hinge-limit', axis: bone.hingeAxis, value: rot[idx], limit: [lo, hi], severity: 'fail' });
        maxDeviationDeg = Math.max(maxDeviationDeg, over);
      }
      const offIdx = [0, 1, 2].filter((i) => i !== idx);
      const off = Math.hypot(rot[offIdx[0]], rot[offIdx[1]]);
      if (off > twistLimitDeg) {
        flags.push({ bone: name, kind: 'twist', value: +off.toFixed(2), limit: twistLimitDeg, severity: 'fail' });
        maxDeviationDeg = Math.max(maxDeviationDeg, off - twistLimitDeg);
      }
    } else {
      for (let i = 0; i < 3; i++) {
        if (rot[i] < lo || rot[i] > hi) {
          const over = rot[i] < lo ? lo - rot[i] : rot[i] - hi;
          flags.push({ bone: name, kind: 'limit', axis: ['x', 'y', 'z'][i], value: rot[i], limit: [lo, hi], severity: 'fail' });
          maxDeviationDeg = Math.max(maxDeviationDeg, over);
        }
      }
    }
    if (Math.abs(rot[1]) > gimbalWarnDeg) {
      gimbalWarnings.push({
        bone: name, middleDeg: rot[1],
        warning: `gan gimbal lock: ry = ${rot[1].toFixed(1)} do`,
      });
    }
  }
  return {
    ok: flags.length === 0,
    flags,
    maxDeviationDeg: +maxDeviationDeg.toFixed(2),
    checkedBones,
    gimbalWarnings,
  };
}

// ===========================================================================
// ROTATION SETTINGS (tung xuong, tren pose map)
// ===========================================================================

/** fkRotationOffset(pose, bone, offsetDeg) — cong offset Euler vao xuong. */
export function fkRotationOffset(pose, bone, offsetDeg) {
  checkPose(pose, 'fkRotationOffset');
  if (!pose[bone]) throw new Error(`fkRotationOffset: pose khong co xuong '${bone}'`);
  if (!isVec3(offsetDeg)) throw new Error('fkRotationOffset: offsetDeg phai la [rx,ry,rz] do');
  const out = deepCopy(pose);
  const cur = rotOf(out[bone]);
  out[bone].rotDeg = [0, 1, 2].map((i) => wrapDeg(cur[i] + offsetDeg[i]));
  return out;
}

/** fkRotationCorrection(pose, bone, correctionDeg) — cong goc hieu chinh (sau khi do lech). */
export function fkRotationCorrection(pose, bone, correctionDeg) {
  return fkRotationOffset(pose, bone, correctionDeg);
}

/**
 * fkRotationPivot(pivots, bone, pivot) — luu diem pivot xoay [x,y,z] (m,
 * toa do local cua parent) cho xuong; tra map pivots moi. Chi la du lieu.
 */
export function fkRotationPivot(pivots, bone, pivot) {
  if (typeof bone !== 'string' || !bone) throw new Error('fkRotationPivot: bone phai la chuoi khong rong');
  if (!isVec3(pivot)) throw new Error('fkRotationPivot: pivot phai la [x,y,z] m');
  const out = deepCopy(pivots || {});
  out[bone] = [...pivot];
  return out;
}

/**
 * fkRotationInheritance(pose, bone, parentRotDeg, inherit=true) — neu
 * inherit: rot xuong = parentRot * localRot (ma tran, order XYZ);
 * neu false: giu nguyen local. Tra pose moi.
 */
export function fkRotationInheritance(pose, bone, parentRotDeg, inherit = true) {
  checkPose(pose, 'fkRotationInheritance');
  if (!pose[bone]) throw new Error(`fkRotationInheritance: pose khong co xuong '${bone}'`);
  if (!isVec3(parentRotDeg)) throw new Error('fkRotationInheritance: parentRotDeg phai la [rx,ry,rz] do');
  const out = deepCopy(pose);
  if (!inherit) return out;
  const R = matMul(eulerToMat(parentRotDeg), eulerToMat(rotOf(out[bone])));
  out[bone].rotDeg = matToEulerDeg(R);
  return out;
}

/** fkRotationInfluence(pose, bone, targetRotDeg, influence 0..1) — keo rot ve dich theo trong so. */
export function fkRotationInfluence(pose, bone, targetRotDeg, influence) {
  checkPose(pose, 'fkRotationInfluence');
  if (!pose[bone]) throw new Error(`fkRotationInfluence: pose khong co xuong '${bone}'`);
  if (!isVec3(targetRotDeg)) throw new Error('fkRotationInfluence: targetRotDeg phai la [rx,ry,rz] do');
  if (!Number.isFinite(influence) || influence < 0 || influence > 1) {
    throw new Error('fkRotationInfluence: influence phai trong [0,1]');
  }
  const out = deepCopy(pose);
  const cur = rotOf(out[bone]);
  out[bone].rotDeg = [0, 1, 2].map((i) => wrapDeg(lerpAngleDeg(cur[i], targetRotDeg[i], influence)));
  return out;
}

/** fkRotationBlend(pose, bone, rotA, rotB, t) — dat rot xuong = noi suy rotA->rotB theo t. */
export function fkRotationBlend(pose, bone, rotA, rotB, t) {
  checkPose(pose, 'fkRotationBlend');
  if (!pose[bone]) throw new Error(`fkRotationBlend: pose khong co xuong '${bone}'`);
  if (!isVec3(rotA) || !isVec3(rotB)) throw new Error('fkRotationBlend: rotA/rotB phai la [rx,ry,rz] do');
  const tt = clamp(Number.isFinite(t) ? t : 0, 0, 1);
  const out = deepCopy(pose);
  out[bone].rotDeg = [0, 1, 2].map((i) => wrapDeg(lerpAngleDeg(rotA[i], rotB[i], tt)));
  return out;
}

/**
 * fkRotationInterpolation(rotA, rotB, t, order='XYZ') — noi suy 2 Euler
 * bang slerp quaternion (ton trong order), tra Euler theo order do.
 */
export function fkRotationInterpolation(rotA, rotB, t, order = 'XYZ') {
  if (!isVec3(rotA) || !isVec3(rotB)) {
    throw new Error('fkRotationInterpolation: rotA/rotB phai la [rx,ry,rz] do');
  }
  const tt = clamp(Number.isFinite(t) ? t : 0, 0, 1);
  const q = quatSlerp(eulerToQuat(rotA, order), eulerToQuat(rotB, order), tt);
  return quatToEulerDeg(q, order);
}

/** fkRotationSmoothing(rotations, opts={strength:1, passes:1}) — lam muot chuoi Euler (unwrap truoc). */
export function fkRotationSmoothing(rotations, opts = {}) {
  if (!Array.isArray(rotations) || rotations.length === 0) {
    throw new Error('fkRotationSmoothing: rotations phai la mang khong rong');
  }
  const strength = opts.strength !== undefined ? opts.strength : 1;
  const passes = opts.passes !== undefined ? opts.passes : 1;
  const unwrapped = rotationContinuity(rotations);
  const smoothed = smoothVecSeries(unwrapped, strength, passes);
  return smoothed.map((r) => r.map((v) => wrapDeg(v)));
}

/**
 * fkRotationDamping(pose, bone, targetRotDeg, damping 0..1) — tien ve dich
 * 1 phan (1-damping); damping=1 la dung yen, 0 la toi dich ngay.
 */
export function fkRotationDamping(pose, bone, targetRotDeg, damping) {
  if (!Number.isFinite(damping) || damping < 0 || damping > 1) {
    throw new Error('fkRotationDamping: damping phai trong [0,1]');
  }
  return fkRotationInfluence(pose, bone, targetRotDeg, 1 - damping);
}

/**
 * fkRotationConstraint(pose, bone, limits) — kep rot xuong theo limits
 * {min:[...], max:[...]} hoac {axis:'x'|'y'|'z', minDeg, maxDeg}.
 * Tra {pose, clamped}.
 */
export function fkRotationConstraint(pose, bone, limits) {
  checkPose(pose, 'fkRotationConstraint');
  if (!pose[bone]) throw new Error(`fkRotationConstraint: pose khong co xuong '${bone}'`);
  const out = deepCopy(pose);
  const rot = rotOf(out[bone]);
  let next = [...rot];
  let clamped = false;
  if (limits && limits.axis) {
    const idx = AXIS_INDEX[limits.axis];
    if (idx === undefined) throw new Error("fkRotationConstraint: axis phai la 'x'|'y'|'z'");
    const lo = Number.isFinite(limits.minDeg) ? limits.minDeg : -180;
    const hi = Number.isFinite(limits.maxDeg) ? limits.maxDeg : 180;
    const v = clamp(next[idx], lo, hi);
    if (v !== next[idx]) { next[idx] = v; clamped = true; }
  } else if (limits && Array.isArray(limits.min) && Array.isArray(limits.max)) {
    for (let i = 0; i < 3; i++) {
      const v = clamp(next[i], limits.min[i], limits.max[i]);
      if (v !== next[i]) { next[i] = v; clamped = true; }
    }
  } else {
    throw new Error('fkRotationConstraint: limits phai la {axis,minDeg,maxDeg} hoac {min:[...], max:[...]}');
  }
  out[bone].rotDeg = next.map((v) => wrapDeg(v));
  return { pose: out, clamped };
}

// ===========================================================================
// POSE EDITOR — bien doi pose
// ===========================================================================

function lerpPoseMaps(a, b, t) {
  const out = {};
  const names = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const name of names) {
    const ea = a[name], eb = b[name];
    if (!ea) { out[name] = deepCopy(eb); continue; }
    if (!eb) { out[name] = deepCopy(ea); continue; }
    const entry = {
      rotDeg: [0, 1, 2].map((i) => wrapDeg(lerpAngleDeg(rotOf(ea)[i], rotOf(eb)[i], t))),
    };
    if (ea.pos || eb.pos) {
      const pa = posOf(ea), pb = posOf(eb);
      entry.pos = [0, 1, 2].map((i) => pa[i] + (pb[i] - pa[i]) * t);
    }
    if (ea.scale || eb.scale) {
      const sa = ea.scale || [1, 1, 1], sb = eb.scale || [1, 1, 1];
      entry.scale = [0, 1, 2].map((i) => sa[i] + (sb[i] - sa[i]) * t);
    }
    out[name] = entry;
  }
  return out;
}

/** poseRelax(pose, restPose, weight=1) — keo pose ve rest theo trong so 0..1. */
export function poseRelax(pose, restPose, weight = 1) {
  checkPose(pose, 'poseRelax');
  checkPose(restPose, 'poseRelax');
  const w = clamp(Number.isFinite(weight) ? weight : 1, 0, 1);
  return lerpPoseMaps(pose, restPose, w);
}

/** poseBreakdown(poseA, poseB, t=0.5) — pose giua 2 pose (in-between). */
export function poseBreakdown(poseA, poseB, t = 0.5) {
  checkPose(poseA, 'poseBreakdown');
  checkPose(poseB, 'poseBreakdown');
  return lerpPoseMaps(poseA, poseB, clamp(Number.isFinite(t) ? t : 0.5, 0, 1));
}

/**
 * poseExaggerate(pose, factor, restPose=null) — nhan bien do xoay so voi
 * rest (mac dinh rest = rot 0): rot = rest + (rot - rest) * factor.
 */
export function poseExaggerate(pose, factor, restPose = null) {
  checkPose(pose, 'poseExaggerate');
  if (!Number.isFinite(factor)) throw new Error('poseExaggerate: factor phai la so');
  const out = deepCopy(pose);
  for (const [name, entry] of Object.entries(out)) {
    const rest = restPose && restPose[name] ? rotOf(restPose[name]) : [0, 0, 0];
    const cur = rotOf(entry);
    out[name].rotDeg = [0, 1, 2].map((i) => wrapDeg(rest[i] + (cur[i] - rest[i]) * factor));
  }
  return out;
}

/**
 * poseOffset(pose, offsets) — cong offset tung xuong: offsets {bone: [rx,ry,rz]}
 * hoac {bone: {rotDeg, pos}}. Tra pose moi.
 */
export function poseOffset(pose, offsets) {
  checkPose(pose, 'poseOffset');
  if (!offsets || typeof offsets !== 'object') throw new Error('poseOffset: offsets phai la object');
  const out = deepCopy(pose);
  for (const [bone, off] of Object.entries(offsets)) {
    if (!out[bone]) throw new Error(`poseOffset: pose khong co xuong '${bone}'`);
    if (Array.isArray(off)) {
      if (!isVec3(off)) throw new Error(`poseOffset: offset cua '${bone}' phai la [rx,ry,rz]`);
      const cur = rotOf(out[bone]);
      out[bone].rotDeg = [0, 1, 2].map((i) => wrapDeg(cur[i] + off[i]));
    } else if (off && typeof off === 'object') {
      if (off.rotDeg) {
        if (!isVec3(off.rotDeg)) throw new Error(`poseOffset: rotDeg cua '${bone}' phai la [rx,ry,rz]`);
        const cur = rotOf(out[bone]);
        out[bone].rotDeg = [0, 1, 2].map((i) => wrapDeg(cur[i] + off.rotDeg[i]));
      }
      if (off.pos) {
        if (!isVec3(off.pos)) throw new Error(`poseOffset: pos cua '${bone}' phai la [x,y,z]`);
        const cur = posOf(out[bone]);
        out[bone].pos = [0, 1, 2].map((i) => cur[i] + off.pos[i]);
      }
    } else {
      throw new Error(`poseOffset: offset cua '${bone}' phai la [rx,ry,rz] hoac {rotDeg, pos}`);
    }
  }
  return out;
}

/**
 * poseStabilize(poses, opts={window:3}) — lam muot jitter qua chuoi pose
 * (trung binh truot theo cua so, unwrap Euler truoc). Tra chuoi pose moi.
 */
export function poseStabilize(poses, opts = {}) {
  if (!Array.isArray(poses) || poses.length === 0) {
    throw new Error('poseStabilize: poses phai la mang khong rong');
  }
  const window = opts.window !== undefined ? opts.window : 3;
  if (!Number.isInteger(window) || window < 1) throw new Error('poseStabilize: window phai la so nguyen >= 1');
  const half = Math.floor(window / 2);
  const names = [...new Set(poses.flatMap((p) => { checkPose(p, 'poseStabilize'); return Object.keys(p); }))];
  // Unwrap tung xuong / truc doc chuoi.
  const series = {};
  for (const name of names) {
    const rots = poses.map((p) => rotOf(p[name]));
    series[name] = { rot: rotationContinuity(rots), pos: poses.map((p) => posOf(p[name])) };
  }
  const out = poses.map((p) => deepCopy(p));
  for (let i = 0; i < poses.length; i++) {
    for (const name of names) {
      if (!out[i][name]) out[i][name] = { rotDeg: [0, 0, 0], pos: [0, 0, 0] };
      const lo = Math.max(0, i - half), hi = Math.min(poses.length - 1, i + half);
      const count = hi - lo + 1;
      out[i][name].rotDeg = [0, 1, 2].map((k) => {
        let s = 0;
        for (let j = lo; j <= hi; j++) s += series[name].rot[j][k];
        return wrapDeg(s / count);
      });
      out[i][name].pos = [0, 1, 2].map((k) => {
        let s = 0;
        for (let j = lo; j <= hi; j++) s += series[name].pos[j][k];
        return +(s / count).toFixed(5);
      });
    }
  }
  return out;
}

/** poseCorrect(pose, profile, opts) — kep pose ve trong hinge limit (qua fkTransformLimits). */
export function poseCorrect(pose, profile, opts = {}) {
  const res = fkTransformLimits(pose, profile, opts);
  return { pose: res.pose, corrections: res.clamped };
}

/**
 * poseSpaceConvert(pose, profile, from='local', to='world') — doi khong gian
 * xoay (va pos) qua chuoi parent. GIA DINH: pos trong pose map la OFFSET
 * TUONG DOI so voi parent (nhu profile.bones[].pos). Rot local->world:
 * R_world = R_parentWorld * R_local; nguoc lai R_local = R_parentWorld^T *
 * R_world. Pos world = pos_parentWorld + R_parentWorld * pos_local.
 * Tra pose moi; throw neu from==to hoac khong biet huong.
 */
export function poseSpaceConvert(pose, profile, from = 'local', to = 'world') {
  checkPose(pose, 'poseSpaceConvert');
  if (!profile || !Array.isArray(profile.bones)) {
    throw new Error('poseSpaceConvert: profile can co bones[]');
  }
  if (from === to) throw new Error('poseSpaceConvert: from va to khac nhau');
  if (!((from === 'local' && to === 'world') || (from === 'world' && to === 'local'))) {
    throw new Error("poseSpaceConvert: chi ho tro local<->world");
  }
  const byName = boneMapOf(profile);
  const order = [];
  const visit = (name) => {
    if (order.includes(name)) return;
    const b = byName[name];
    if (b && b.parent && byName[b.parent]) visit(b.parent);
    order.push(name);
  };
  for (const b of profile.bones) visit(b.name);
  const out = deepCopy(pose);
  if (from === 'local') {
    const worldR = {}, worldP = {};
    for (const name of order) {
      const entry = pose[name];
      if (!entry) continue;
      const localR = eulerToMat(rotOf(entry));
      const localP = posOf(entry);
      const parent = byName[name] ? byName[name].parent : null;
      if (parent && worldR[parent]) {
        worldR[name] = matMul(worldR[parent], localR);
        const rotated = matVec(worldR[parent], localP);
        worldP[name] = [0, 1, 2].map((i) => worldP[parent][i] + rotated[i]);
      } else {
        worldR[name] = localR;
        worldP[name] = [...localP];
      }
      out[name].rotDeg = matToEulerDeg(worldR[name]);
      out[name].pos = worldP[name].map((v) => +v.toFixed(5));
    }
  } else {
    const worldR = {}, worldP = {};
    for (const name of order) {
      const entry = pose[name];
      if (!entry) continue;
      worldR[name] = eulerToMat(rotOf(entry));
      worldP[name] = posOf(entry);
      const parent = byName[name] ? byName[name].parent : null;
      if (parent && worldR[parent]) {
        const localR = matMul(matTranspose(worldR[parent]), worldR[name]);
        const d = [0, 1, 2].map((i) => worldP[name][i] - worldP[parent][i]);
        const localP = matVec(matTranspose(worldR[parent]), d);
        out[name].rotDeg = matToEulerDeg(localR);
        out[name].pos = localP.map((v) => +v.toFixed(5));
      }
    }
  }
  return out;
}

// ===========================================================================
// IK/FK THEO CHI (per-limb) — blend/weight chi dinh, snap qua module 10
// ===========================================================================

export const LIMB_CHAINS = {
  arm_L: 'arm_L', arm_R: 'arm_R', leg_L: 'leg_L', leg_R: 'leg_R',
  hand_L: 'arm_L', hand_R: 'arm_R', foot_L: 'leg_L', foot_R: 'leg_R',
};

/** listLimbs(profile) — cac chain IK/FK co trong profile.ikChains. */
export function listLimbs(profile) {
  return profile && profile.ikChains ? Object.keys(profile.ikChains) : [];
}

/**
 * perLimbBones(profile, limb) — xuong thuoc chi: root..effector cua chain
 * (vd arm_L -> shoulder_L, upperArm_L, lowerArm_L, hand_L).
 */
export function perLimbBones(profile, limb) {
  if (!profile || !profile.ikChains || !profile.ikChains[limb]) {
    throw new Error(`perLimbBones: profile khong co chain '${limb}'`);
  }
  const c = profile.ikChains[limb];
  return [...new Set([c.root, c.mid, c.end, c.effector].filter(Boolean))];
}

/**
 * ikFkBlendPerLimb(fkPose, ikPose, limb, t, profile) — blend IK/FK chi
 * tren xuong cua 1 chi; xuong ngoai chi lay tu fkPose. Tra pose moi.
 */
export function ikFkBlendPerLimb(fkPose, ikPose, limb, t, profile) {
  checkPose(fkPose, 'ikFkBlendPerLimb');
  checkPose(ikPose, 'ikFkBlendPerLimb');
  const bones = perLimbBones(profile, limb);
  const tt = clamp(Number.isFinite(t) ? t : 0, 0, 1);
  const out = deepCopy(fkPose);
  for (const b of bones) {
    if (!ikPose[b]) continue;
    const fk = fkPose[b] || { rotDeg: [0, 0, 0], pos: [0, 0, 0] };
    const ik = ikPose[b];
    out[b] = {
      rotDeg: [0, 1, 2].map((i) => wrapDeg(lerpAngleDeg(rotOf(fk)[i], rotOf(ik)[i], tt))),
      pos: [0, 1, 2].map((i) => posOf(fk)[i] + (posOf(ik)[i] - posOf(fk)[i]) * tt),
    };
  }
  return out;
}

// ===========================================================================
// POSE LIBRARY (Map trong bo nho — KHONG localStorage) + SELECTION SETS
// ===========================================================================

/**
 * createPoseLibrary() — Map rong: name -> {pose, category, tags, bookmarked}.
 * Moi thao tac tra Map MOI (khong mutate Map cu) de UI giu snapshot.
 */
export function createPoseLibrary() { return new Map(); }
function checkLibrary(lib, fn) {
  if (!(lib instanceof Map)) throw new Error(`${fn}: lib phai la Map tu createPoseLibrary()`);
}
function copyLibrary(lib) { return new Map([...lib.entries()].map(([k, v]) => [k, deepCopy(v)])); }

/** savePose(lib, name, pose, meta={category, tags, bookmarked}) — luu/ghi de pose. */
export function savePose(lib, name, pose, meta = {}) {
  checkLibrary(lib, 'savePose');
  if (typeof name !== 'string' || !name) throw new Error('savePose: name phai la chuoi khong rong');
  checkPose(pose, 'savePose');
  const out = copyLibrary(lib);
  out.set(name, {
    pose: deepCopy(pose),
    category: typeof meta.category === 'string' && meta.category ? meta.category : 'uncategorized',
    tags: Array.isArray(meta.tags) ? [...new Set(meta.tags.filter((t) => typeof t === 'string'))] : [],
    bookmarked: !!meta.bookmarked,
  });
  return out;
}

/** loadPose(lib, name) — tra pose copy, hoac null neu khong co. */
export function loadPose(lib, name) {
  checkLibrary(lib, 'loadPose');
  const entry = lib.get(name);
  return entry ? deepCopy(entry.pose) : null;
}

/** listPoses(lib, filter={category, tag, bookmarked}) — [{name, category, tags, bookmarked}]. */
export function listPoses(lib, filter = {}) {
  checkLibrary(lib, 'listPoses');
  const out = [];
  for (const [name, e] of lib.entries()) {
    if (filter.category && e.category !== filter.category) continue;
    if (filter.tag && !e.tags.includes(filter.tag)) continue;
    if (filter.bookmarked !== undefined && e.bookmarked !== !!filter.bookmarked) continue;
    out.push({ name, category: e.category, tags: [...e.tags], bookmarked: e.bookmarked });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** deletePose(lib, name) — tra Map moi (khong throw neu khong co). */
export function deletePose(lib, name) {
  checkLibrary(lib, 'deletePose');
  const out = copyLibrary(lib);
  out.delete(name);
  return out;
}

/** poseSearch(lib, query) — tim theo ten/category/tag (khong phan biet hoa/thuong). */
export function poseSearch(lib, query) {
  checkLibrary(lib, 'poseSearch');
  const q = String(query || '').toLowerCase();
  if (!q) return listPoses(lib);
  return listPoses(lib).filter((e) =>
    e.name.toLowerCase().includes(q)
    || e.category.toLowerCase().includes(q)
    || e.tags.some((t) => t.toLowerCase().includes(q)));
}

/** poseBookmark(lib, name, bookmarked=true) — danh dau pose; tra Map moi. */
export function poseBookmark(lib, name, bookmarked = true) {
  checkLibrary(lib, 'poseBookmark');
  if (!lib.has(name)) throw new Error(`poseBookmark: khong co pose '${name}'`);
  const out = copyLibrary(lib);
  out.get(name).bookmarked = !!bookmarked;
  return out;
}

/** poseSetCategory(lib, name, category) — doi category; tra Map moi. */
export function poseSetCategory(lib, name, category) {
  checkLibrary(lib, 'poseSetCategory');
  if (!lib.has(name)) throw new Error(`poseSetCategory: khong co pose '${name}'`);
  if (typeof category !== 'string' || !category) throw new Error('poseSetCategory: category phai la chuoi khong rong');
  const out = copyLibrary(lib);
  out.get(name).category = category;
  return out;
}

/** poseAddTag / poseRemoveTag(lib, name, tag) — them/bot tag; tra Map moi. */
export function poseAddTag(lib, name, tag) {
  checkLibrary(lib, 'poseAddTag');
  if (!lib.has(name)) throw new Error(`poseAddTag: khong co pose '${name}'`);
  if (typeof tag !== 'string' || !tag) throw new Error('poseAddTag: tag phai la chuoi khong rong');
  const out = copyLibrary(lib);
  const tags = out.get(name).tags;
  if (!tags.includes(tag)) tags.push(tag);
  return out;
}
export function poseRemoveTag(lib, name, tag) {
  checkLibrary(lib, 'poseRemoveTag');
  if (!lib.has(name)) throw new Error(`poseRemoveTag: khong co pose '${name}'`);
  const out = copyLibrary(lib);
  out.get(name).tags = out.get(name).tags.filter((t) => t !== tag);
  return out;
}

/**
 * poseBatchApply(lib, names, fn) — ap fn(pose)->pose moi len nhieu pose
 * da luu; tra Map moi. fn phai tra pose map hop le.
 */
export function poseBatchApply(lib, names, fn) {
  checkLibrary(lib, 'poseBatchApply');
  if (!Array.isArray(names) || names.length === 0) throw new Error('poseBatchApply: names phai la mang khong rong');
  if (typeof fn !== 'function') throw new Error('poseBatchApply: fn phai la function');
  const out = copyLibrary(lib);
  for (const name of names) {
    if (!out.has(name)) throw new Error(`poseBatchApply: khong co pose '${name}'`);
    const next = fn(deepCopy(out.get(name).pose));
    checkPose(next, 'poseBatchApply: fn');
    out.get(name).pose = deepCopy(next);
  }
  return out;
}

/** poseBlend(poseA, poseB, t) — noi suy 2 pose theo t 0..1. */
export function poseBlend(poseA, poseB, t) {
  checkPose(poseA, 'poseBlend');
  checkPose(poseB, 'poseBlend');
  return lerpPoseMaps(poseA, poseB, clamp(Number.isFinite(t) ? t : 0.5, 0, 1));
}

/** poseInterpolation(poseA, poseB, steps) — steps pose noi suy (gom 2 dau). */
export function poseInterpolation(poseA, poseB, steps) {
  checkPose(poseA, 'poseInterpolation');
  checkPose(poseB, 'poseInterpolation');
  if (!Number.isInteger(steps) || steps < 2) {
    throw new Error('poseInterpolation: steps phai la so nguyen >= 2');
  }
  const out = [];
  for (let i = 0; i < steps; i++) out.push(lerpPoseMaps(poseA, poseB, i / (steps - 1)));
  return out;
}

/** poseCompare / poseValidate — alias FK cho Pose Editor (cung ket qua fk*). */
export function poseCompare(poseA, poseB) { return fkComparePose(poseA, poseB); }
export function poseValidate(pose, profile, opts = {}) { return fkValidatePose(pose, profile, opts); }

/**
 * poseRetiming(clip, newDuration, opts={fps}) — doi thoi luong clip: lay mau
 * lai theo fps (mac dinh fps cu), noi suy tuyen tinh theo thoi gian
 * chuan hoa. Tra clip moi (ten + ' (retimed)' neu doi duration).
 */
export function poseRetiming(clip, newDuration, opts = {}) {
  checkClip(clip, 'poseRetiming');
  if (!Number.isFinite(newDuration) || newDuration <= 0) {
    throw new Error('poseRetiming: newDuration phai > 0');
  }
  const fps = opts.fps !== undefined ? opts.fps : clip.fps;
  if (!Number.isFinite(fps) || fps <= 0) throw new Error('poseRetiming: fps phai > 0');
  const n = Math.round(newDuration * fps) + 1;
  const times = [];
  for (let i = 0; i < n; i++) times.push(i / fps);
  times[n - 1] = newDuration;
  const sampleAt = (tr, t) => {
    const src = t * (clip.duration / newDuration);
    if (src <= tr.times[0]) return { rot: [...tr.rotationsDeg[0]], pos: tr.positions ? [...tr.positions[0]] : null };
    if (src >= tr.times[tr.times.length - 1]) {
      const last = tr.times.length - 1;
      return { rot: [...tr.rotationsDeg[last]], pos: tr.positions ? [...tr.positions[last]] : null };
    }
    let i = 0;
    while (i < tr.times.length - 2 && tr.times[i + 1] < src) i++;
    const u = (src - tr.times[i]) / (tr.times[i + 1] - tr.times[i]);
    const rot = [0, 1, 2].map((k) => wrapDeg(lerpAngleDeg(tr.rotationsDeg[i][k], tr.rotationsDeg[i + 1][k], u)));
    const pos = tr.positions
      ? [0, 1, 2].map((k) => tr.positions[i][k] + (tr.positions[i + 1][k] - tr.positions[i][k]) * u)
      : null;
    return { rot, pos };
  };
  const tracks = {};
  for (const [bone, tr] of Object.entries(clip.tracks)) {
    const rotationsDeg = [];
    const positions = [];
    let hasPos = false;
    for (const t of times) {
      const s = sampleAt(tr, t);
      rotationsDeg.push(s.rot.map((v) => +v.toFixed(4)));
      if (s.pos) { hasPos = true; positions.push(s.pos.map((v) => +v.toFixed(5))); }
      else positions.push([0, 0, 0]);
    }
    const nt = { times: [...times], rotationsDeg };
    if (hasPos) nt.positions = positions;
    tracks[bone] = nt;
  }
  return {
    name: newDuration === clip.duration ? clip.name : `${clip.name} (retimed)`,
    duration: newDuration, fps, procedural: true, tracks,
  };
}

/** poseBaking(keys, opts) — alias fkBakeAnimation cho Pose Editor. */
export function poseBaking(keys, opts = {}) { return fkBakeAnimation(keys, opts); }

/**
 * poseSymmetry(pose) — mirror pose qua mat phang YZ: doi _L<->_R, dao dau
 * x cua pos, dao dau ry/rz, giu rx (cung quy uoc module 11 mirrorPose).
 */
export function poseSymmetry(pose) {
  checkPose(pose, 'poseSymmetry');
  const out = {};
  for (const [name, v] of Object.entries(pose)) {
    let mirrored = name;
    if (name.endsWith('_L')) mirrored = name.slice(0, -2) + '_R';
    else if (name.endsWith('_R')) mirrored = name.slice(0, -2) + '_L';
    const rot = rotOf(v);
    const pos = posOf(v);
    out[mirrored] = {
      rotDeg: [wrapDeg(rot[0]), wrapDeg(-rot[1]), wrapDeg(-rot[2])],
      pos: [-pos[0], pos[1], pos[2]],
    };
    if (Array.isArray(v.scale)) out[mirrored].scale = [...v.scale];
  }
  return out;
}

/**
 * poseThumbnail(pose, profile=null) — DU LIEU mo ta pose (KHONG anh):
 * so xuong, goc xoay lon nhat/trung binh, do mo tay/chan, guc/ngua than,
 * nghien dau + chuoi tom tat de UI hien thay anh thumbnail.
 */
export function poseThumbnail(pose, profile = null) {
  checkPose(pose, 'poseThumbnail');
  const names = Object.keys(pose);
  let maxRotDeg = 0, sum = 0;
  for (const name of names) {
    const m = Math.hypot(...rotOf(pose[name]));
    maxRotDeg = Math.max(maxRotDeg, m);
    sum += m;
  }
  const armSpread = (side) => {
    const ua = rotOf(pose[`upperArm_${side}`]);
    const la = rotOf(pose[`lowerArm_${side}`]);
    return { upperArmRz: ua[2], elbowFlexDeg: side === 'L' ? la[2] : -la[2] };
  };
  const legBend = (side) => {
    const ul = rotOf(pose[`upperLeg_${side}`]);
    const ll = rotOf(pose[`lowerLeg_${side}`]);
    return { hipRx: ul[0], kneeFlexDeg: ll[0] };
  };
  const spineBendDeg = rotOf(pose.spine)[0] + rotOf(pose.chest)[0];
  const headTiltDeg = rotOf(pose.head)[0];
  const arms = { L: armSpread('L'), R: armSpread('R') };
  const legs = { L: legBend('L'), R: legBend('R') };
  const summary = names.length === 0
    ? 'pose rong'
    : `pose ${names.length} xuong · xoay lon nhat ${maxRotDeg.toFixed(0)} do · `
    + `tay L/R ${arms.L.elbowFlexDeg.toFixed(0)}/${arms.R.elbowFlexDeg.toFixed(0)} do · `
    + `goi L/R ${legs.L.kneeFlexDeg.toFixed(0)}/${legs.R.kneeFlexDeg.toFixed(0)} do · `
    + `than ${spineBendDeg.toFixed(0)} do · dau ${headTiltDeg.toFixed(0)} do`;
  return {
    bones: names.length,
    maxRotDeg: +maxRotDeg.toFixed(2),
    meanRotDeg: names.length ? +(sum / names.length).toFixed(2) : 0,
    arms, legs, spineBendDeg: +spineBendDeg.toFixed(2), headTiltDeg: +headTiltDeg.toFixed(2),
    profileId: profile && profile.id ? profile.id : null,
    summary,
  };
}

/** poseHotkeys() — bang phim tat DU LIEU cho Pose Editor (UI tu gan su kien). */
export function poseHotkeys() {
  return [
    { key: 'T', action: 'applyPreset:TPose', description: 'Ap preset T-Pose' },
    { key: 'A', action: 'applyPreset:APose', description: 'Ap preset A-Pose' },
    { key: 'R', action: 'poseRelax', description: 'Relax pose ve rest' },
    { key: 'M', action: 'poseSymmetry', description: 'Mirror pose (doi ben)' },
    { key: 'C', action: 'poseCopy', description: 'Copy pose hien tai' },
    { key: 'V', action: 'posePaste', description: 'Paste pose' },
    { key: 'D', action: 'poseDuplicate', description: 'Duplicate pose' },
    { key: 'B', action: 'poseBreakdown', description: 'Breakdown giua 2 pose' },
    { key: 'X', action: 'poseExaggerate', description: 'Exaggerate bien do xoay' },
    { key: 'Ctrl+S', action: 'poseSave', description: 'Luu pose vao library' },
    { key: 'Ctrl+O', action: 'poseLoad', description: 'Nap pose tu library' },
    { key: 'Ctrl+Z', action: 'poseUndo', description: 'Undo (UI giu lich su)' },
    { key: '[', action: 'poseBlendDown', description: 'Giam blend pose' },
    { key: ']', action: 'poseBlendUp', description: 'Tang blend pose' },
    { key: '1..9', action: 'applyPreset:numbered', description: 'Ap preset theo so thu tu' },
    { key: 'Space', action: 'posePlayPause', description: 'Phat/dung clip pose (UI)' },
  ];
}

// --- Selection sets (Map trong bo nho) --------------------------------------
export function createSelectionSets() { return new Map(); }
function checkSets(sets, fn) {
  if (!(sets instanceof Map)) throw new Error(`${fn}: sets phai la Map tu createSelectionSets()`);
}
export function addSelectionSet(sets, name, bones) {
  checkSets(sets, 'addSelectionSet');
  if (typeof name !== 'string' || !name) throw new Error('addSelectionSet: name phai la chuoi khong rong');
  if (!Array.isArray(bones) || bones.length === 0 || !bones.every((b) => typeof b === 'string')) {
    throw new Error('addSelectionSet: bones phai la mang ten xuong khong rong');
  }
  const out = new Map(sets);
  out.set(name, [...new Set(bones)]);
  return out;
}
export function getSelectionSet(sets, name) {
  checkSets(sets, 'getSelectionSet');
  const v = sets.get(name);
  return v ? [...v] : null;
}
export function listSelectionSets(sets) {
  checkSets(sets, 'listSelectionSets');
  return [...sets.entries()].map(([name, bones]) => ({ name, bones: [...bones] }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
export function removeSelectionSet(sets, name) {
  checkSets(sets, 'removeSelectionSet');
  const out = new Map(sets);
  out.delete(name);
  return out;
}

// ===========================================================================
// POSE PRESETS (theo profile human — chi xoay, pos lay tu profile)
// ===========================================================================

// Goc xoay [rx,ry,rz] do; chi xuong co trong preset moi xoay, con lai rot 0.
// Gioi han da kiem: elbow L rz 0..145 / R rz -145..0; knee rx 0..135;
// wrist rx -70..70; ankle rx -45..45; upperArm moi truc +-120;
// spine/chest +-30; head +-60; khong co truc giua (ry) nao > 80 do.
const PRESET_ROTATIONS = {
  'T-Pose': {},
  'A-Pose': {
    upperArm_L: [0, 0, 45], upperArm_R: [0, 0, -45],
  },
  'Relaxed': {
    upperArm_L: [0, 0, 70], upperArm_R: [0, 0, -70],
    lowerArm_L: [0, 0, 10], lowerArm_R: [0, 0, -10],
    spine: [5, 0, 0],
  },
  'Attention': {
    upperArm_L: [0, 0, 90], upperArm_R: [0, 0, -90],
    chest: [-5, 0, 0],
  },
  'Crouch': {
    hips: [20, 0, 0], spine: [15, 0, 0],
    upperLeg_L: [-30, 0, 0], upperLeg_R: [-30, 0, 0],
    lowerLeg_L: [60, 0, 0], lowerLeg_R: [60, 0, 0],
    foot_L: [-20, 0, 0], foot_R: [-20, 0, 0],
    upperArm_L: [0, 0, 30], upperArm_R: [0, 0, -30],
  },
  'Wave': {
    upperArm_R: [0, 0, 110], lowerArm_R: [0, 0, -40], hand_R: [20, 0, 0],
    upperArm_L: [0, 0, 20],
  },
  'Point': {
    upperArm_R: [0, -75, 0], lowerArm_R: [0, 0, 0], hand_R: [0, 0, 0],
    upperArm_L: [0, 0, 60],
  },
  'Guard': {
    upperArm_L: [0, 0, 30], upperArm_R: [0, 0, -30],
    lowerArm_L: [0, 0, 90], lowerArm_R: [0, 0, -90],
  },
  'SwordReady': {
    upperArm_R: [0, -45, -30], lowerArm_R: [0, 0, -60], hand_R: [10, 0, 0],
    upperArm_L: [0, 0, 40],
  },
  'BowDraw': {
    upperArm_L: [0, 75, 0], lowerArm_L: [0, 0, 5],
    upperArm_R: [0, 30, 0], lowerArm_R: [0, 0, -100],
    head: [0, -15, 0],
  },
  'Roar': {
    upperArm_L: [0, 0, -60], upperArm_R: [0, 0, 60],
    lowerArm_L: [0, 0, 20], lowerArm_R: [0, 0, -20],
    chest: [-10, 0, 0], head: [-15, 0, 0],
  },
  'Death': {
    hips: [80, 0, 0], spine: [20, 0, 0], head: [30, 0, 0],
    upperArm_L: [0, 0, -20], upperArm_R: [0, 0, 20],
  },
};

export const POSE_PRESET_NAMES = Object.keys(PRESET_ROTATIONS);
export function listPosePresets() { return [...POSE_PRESET_NAMES]; }

/**
 * getPosePreset(name, profile) — pose map preset: rot 0 moi xuong cua
 * profile, pos lay tu profile, roi ap xoay preset cho xuong co ten.
 * Throw neu preset khong co; xuong preset khong co trong profile thi bo qua.
 */
export function getPosePreset(name, profile) {
  if (!PRESET_ROTATIONS[name]) {
    throw new Error(`getPosePreset: khong co preset '${name}' (co: ${POSE_PRESET_NAMES.join(', ')})`);
  }
  if (!profile || !Array.isArray(profile.bones)) {
    throw new Error('getPosePreset: profile can co bones[]');
  }
  const pose = {};
  for (const b of profile.bones) {
    pose[b.name] = { rotDeg: [0, 0, 0], pos: Array.isArray(b.pos) ? [...b.pos] : [0, 0, 0] };
  }
  for (const [bone, rot] of Object.entries(PRESET_ROTATIONS[name])) {
    if (pose[bone]) pose[bone].rotDeg = [...rot];
  }
  return pose;
}
export const buildPosePreset = getPosePreset;
