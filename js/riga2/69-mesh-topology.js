// 69-mesh-topology.js — RIGA 2.3 (nhom A1 + B + C + G)
// Lam gi: do mesh that + skin/weight that + nhom xuong + che do edit +
//   camera view + cay rig + lip sync envelope + pose->animation + sua
//   truot chan mocap BVH that.
//   - Bone Scale (28): scale cuc bo tung xuong, FK co scale.
//   - Bone Group (44) / Bone Collection (45, 1939): nhom + collection xuong.
//   - Multi-Bone Selection (51): chon nhieu xuong, dao chon, chon theo nhom.
//   - Humanoid Classification (73): phan loai rig tu ten/cau truc xuong.
//   - Character Topology Analysis (74): manifold/boundary/genus cua mesh that.
//   - Mesh Shape Analysis (75): bbox/dien tich/the tich/tam mesh that.
//   - Character Symmetry Detection (76): diem doi xung guong cua mesh that.
//   - Generate Rig Deform Groups (135): deform group theo xuong gan nhat.
//   - Auto Skin Binding (177) / Auto Weight Generation (178) /
//     Auto Weight Cleanup (179) / Auto Weight Normalization (180):
//     weight theo khoang cach diem-doan xuong, toi da 4 influence.
//   - Multiple Armature Binding (653): 1 mesh bind 2 armature, tron skinning.
//   - Edit Mode (1162): sua rest pose (vi tri/do dai xuong) o mode 'edit'.
//   - Camera View (1909): luu/ap dung goc camera (preset front/side/top...).
//   - Local Axis (1918): truc local XYZ tung xuong (world).
//   - Control Only View (1933): loc viewport chi hien control.
//   - Rig Comparison View (1935): so sanh 2 rig (xuong/chieu cao/do dai).
//   - Deform Bones Tree (1942) / Helper Bones Tree (1943) / Prop Rig Tree (1946).
//   - Sort Bones (1950): sap xep xuong theo ten/loai/do sau/do dai.
//   - Audio Lip Sync (1061): RMS envelope audio -> ham mo (khong phoneme).
//   - Pose to Animation (1484): pose (khop 3D) -> clip animation.
//   - Motion Capture IK Correction (335): parse BVH that + khoa toe khi
//     stance + giai lai chan bang two-bone IK, do slide truoc/sau.
// Gioi han (doc truoc khi dung):
//   - File DOC LAP, khong import module khac: toan vec/mat/FK/two-bone
//     duoc copy cuc bo theo convention cua 10/44/47.
//   - Mesh format: {positions: [[x,y,z],...] hoac Float32Array phang,
//     indices?: [i0,i1,i2,...]}. Khong doc file GLB/FBX o day (caller dua
//     mesh da trich); khong three, khong DOM o top-level.
//   - Skinning la linear-blend theo khoang cach diem-doan xuong (khong phai
//     heat diffusion nhu Blender); weight dung de bind/retarget, khong phai
//     weight ve tay.
//   - Audio lip sync dua tren RMS envelope (ham mo theo do lon tieng) —
//     KHONG phai nhan dang phoneme; phoneme-accurate van can model.
//   - BVH: don vi file goc duoc giu nguyen (file CMU o day ~23,4 unit cao;
//     1 unit ≈ 7,4 cm neu subject cao 1,73 m — chi dung de bao cao mm,
//     ti le giam slide khong phu thuoc don vi). Thu tu xoay kenh BVH:
//     R = R1*R2*R3 theo thu tu CHANNELS liet ke.
//   - Don vi met, do, mm khi ghi ro. ES module.
//   FEATURE_MAP: 28, 44, 45, 51, 73, 74, 75, 76, 135, 177, 178, 179, 180,
//   335, 653, 1061, 1162, 1484, 1909, 1918, 1933, 1935, 1939, 1942, 1943,
//   1946, 1950.

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

// --- Math core (ban sao cuc bo) ----------------------------------------------
function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function scaleV(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function mulComp(a, b) { return [a[0] * b[0], a[1] * b[1], a[2] * b[2]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function len(a) { return Math.hypot(a[0], a[1], a[2]); }
function dist(a, b) { return len(sub(a, b)); }
function norm(a) { const l = len(a); return l < 1e-12 ? [0, 0, 0] : scaleV(a, 1 / l); }
function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function angleBetweenDeg(a, b) {
  const la = len(a), lb = len(b);
  if (la < 1e-12 || lb < 1e-12) return 0;
  return Math.acos(clamp(dot(a, b) / (la * lb), -1, 1)) * RAD;
}
function eulerToMat(e) {
  const [rx, ry, rz] = (e || [0, 0, 0]).map((v) => v * DEG);
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  return [
    [cy * cz, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx],
    [cy * sz, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx],
    [-sy, cy * sx, cy * cx],
  ];
}
function matToEuler(m) {
  const sy = clamp(-m[2][0], -1, 1);
  const ry = Math.asin(sy) * RAD;
  const rx = Math.atan2(m[2][1], m[2][2]) * RAD;
  const rz = Math.atan2(m[1][0], m[0][0]) * RAD;
  return [rx, ry, rz];
}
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
function alignMat(a, b) {
  const u = norm(a), v = norm(b);
  const c = clamp(dot(u, v), -1, 1);
  const axis = cross(u, v);
  const s = len(axis);
  if (s < 1e-12) {
    if (c > 0) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const alt = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const k = norm(sub(alt, scaleV(u, dot(alt, u))));
    return axisAngleMat(k, Math.PI);
  }
  return axisAngleMat(scaleV(axis, 1 / s), Math.acos(c));
}
function axisAngleMat(k, angle) {
  const c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
  const [x, y, z] = k;
  return [
    [t * x * x + c, t * x * y - s * z, t * x * z + s * y],
    [t * x * y + s * z, t * y * y + c, t * y * z - s * x],
    [t * x * z - s * y, t * y * z + s * x, t * z * z + c],
  ];
}
function checkVec(v, name) {
  if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite)) {
    throw new Error(`mesh-topology: ${name} phai la [x,y,z] so huu han`);
  }
  return [...v];
}
function checkProfile(profile) {
  if (!profile || !Array.isArray(profile.bones) || profile.bones.length === 0) {
    throw new Error('mesh-topology: can profile co bones[] khac rong');
  }
  return profile;
}
function deepCloneJson(v) { return JSON.parse(JSON.stringify(v)); }

// --- FK world (ban sao cuc bo cua 68, dung cho 1918/1935/skin) --------------
/**
 * computeFkWorld69(profile, pose) — nhu 68.computeFkWorld: {pos, rot,
 * euler, scale} world. pose: {bone: {rotDeg?, pos?, scale?}}.
 */
export function computeFkWorld69(profile, pose = {}) {
  checkProfile(profile);
  const byName = new Map(profile.bones.map((b) => [b.name, b]));
  const pos = {}, rot = {}, euler = {}, wscale = {};
  const done = new Set();
  const compute = (name) => {
    if (done.has(name)) return;
    const bone = byName.get(name);
    if (!bone) throw new Error(`mesh-topology: khong co xuong ${name} trong profile`);
    const entry = pose[name] || {};
    const localRot = eulerToMat(entry.rotDeg || [0, 0, 0]);
    const localScale = entry.scale ? checkVec(entry.scale, `pose[${name}].scale`) : [1, 1, 1];
    if (!bone.parent) {
      pos[name] = entry.pos ? checkVec(entry.pos, `pose[${name}].pos`) : [...bone.pos];
      rot[name] = localRot;
      wscale[name] = [...localScale];
    } else {
      compute(bone.parent);
      const offset = mulComp([...bone.pos], wscale[bone.parent]);
      pos[name] = add(pos[bone.parent], matVec(rot[bone.parent], offset));
      rot[name] = matMul(rot[bone.parent], localRot);
      wscale[name] = mulComp(wscale[bone.parent], localScale);
    }
    euler[name] = matToEuler(rot[name]);
    done.add(name);
  };
  for (const b of profile.bones) compute(b.name);
  return { pos, rot, euler, scale: wscale };
}
/** restWorldPositions69(profile, scaleMap) — vi tri world o pose nghi. */
export function restWorldPositions69(profile, scaleMap = {}) {
  const pose = {};
  for (const [bone, s] of Object.entries(scaleMap)) pose[bone] = { scale: s };
  return computeFkWorld69(profile, pose).pos;
}

// --- Bone Scale (28) -----------------------------------------------------------
/**
 * setBoneScale(pose, boneName, scale) — dat scale cuc bo cho 1 xuong trong
 * pose (tra pose moi, khong mutate). scale: [sx,sy,sz] hoac so (scale deu).
 * Quy uoc: scale cua bone B scale offset tu B toi con cua no.
 */
export function setBoneScale(pose, boneName, scale) {
  if (typeof boneName !== 'string' || boneName === '') throw new Error('setBoneScale: can ten xuong');
  const s = typeof scale === 'number' ? [scale, scale, scale] : checkVec(scale, 'scale');
  if (s.some((v) => !(v > 0))) throw new Error('setBoneScale: scale phai > 0');
  const next = deepCloneJson(pose || {});
  next[boneName] = { ...(next[boneName] || {}), scale: s };
  return next;
}
/** boneWorldScale(profile, pose, boneName) — world scale cua xuong (tich chuoi). */
export function boneWorldScale(profile, pose, boneName) {
  const fk = computeFkWorld69(profile, pose || {});
  if (!fk.scale[boneName]) throw new Error(`boneWorldScale: khong co xuong ${boneName}`);
  return [...fk.scale[boneName]];
}
/** scaledBoneLengthM(profile, pose, boneName) — do dai hieu dung cua xuong. */
export function scaledBoneLengthM(profile, pose, boneName) {
  checkProfile(profile);
  const byName = new Map(profile.bones.map((b) => [b.name, b]));
  const bone = byName.get(boneName);
  if (!bone) throw new Error(`scaledBoneLengthM: khong co xuong ${boneName}`);
  const fk = computeFkWorld69(profile, pose || {});
  const parentScale = bone.parent ? (fk.scale[bone.parent] || [1, 1, 1]) : [1, 1, 1];
  const off = mulComp([...bone.pos], parentScale);
  return len(off);
}

// --- Bone Group (44) -------------------------------------------------------------
/**
 * createBoneGroup(name, boneNames) — nhom xuong co ten (khong rang buoc
 * phai ton tai trong profile luc tao; validate khi gan vao rig).
 */
export function createBoneGroup(name, boneNames = []) {
  if (typeof name !== 'string' || name === '') throw new Error('createBoneGroup: can ten nhom');
  return { name, bones: [...new Set(boneNames.filter((b) => typeof b === 'string' && b !== ''))] };
}
export function addBonesToGroup(group, boneNames) {
  if (!group || typeof group.name !== 'string') throw new Error('addBonesToGroup: group khong hop le');
  const next = deepCloneJson(group);
  for (const b of boneNames || []) {
    if (typeof b === 'string' && b !== '' && !next.bones.includes(b)) next.bones.push(b);
  }
  return next;
}
export function removeBonesFromGroup(group, boneNames) {
  if (!group || typeof group.name !== 'string') throw new Error('removeBonesFromGroup: group khong hop le');
  const drop = new Set(boneNames || []);
  return { ...deepCloneJson(group), bones: group.bones.filter((b) => !drop.has(b)) };
}
export function listBoneGroups(groups) {
  if (!Array.isArray(groups)) throw new Error('listBoneGroups: groups phai la array');
  return groups.map((g) => ({ name: g.name, boneCount: g.bones.length, bones: [...g.bones] }));
}
export function getBonesInGroup(groups, name) {
  const g = (groups || []).find((x) => x.name === name);
  return g ? [...g.bones] : null;
}

// --- Bone Collection (45 / 1939) ---------------------------------------------------
/**
 * createBoneCollection(name, opts) — collection kieu Blender: {name,
 * visible, selectable, color, bones}. Dung chung cho 45 va 1939.
 */
export function createBoneCollection(name, opts = {}) {
  if (typeof name !== 'string' || name === '') throw new Error('createBoneCollection: can ten collection');
  return {
    name,
    visible: opts.visible !== false,
    selectable: opts.selectable !== false,
    color: opts.color || '#ffffff',
    bones: [...new Set((opts.bones || []).filter((b) => typeof b === 'string' && b !== ''))],
  };
}
export function setCollectionVisible(collections, name, visible) {
  if (!Array.isArray(collections)) throw new Error('setCollectionVisible: collections phai la array');
  return collections.map((c) => (c.name === name ? { ...deepCloneJson(c), visible: !!visible } : deepCloneJson(c)));
}
export function setCollectionSelectable(collections, name, selectable) {
  if (!Array.isArray(collections)) throw new Error('setCollectionSelectable: collections phai la array');
  return collections.map((c) => (c.name === name ? { ...deepCloneJson(c), selectable: !!selectable } : deepCloneJson(c)));
}
export function assignBoneToCollection(collections, collectionName, boneName) {
  if (!Array.isArray(collections)) throw new Error('assignBoneToCollection: collections phai la array');
  let found = false;
  const next = collections.map((c) => {
    if (c.name !== collectionName) return deepCloneJson(c);
    found = true;
    const bones = c.bones.includes(boneName) ? [...c.bones] : [...c.bones, boneName];
    return { ...deepCloneJson(c), bones };
  });
  if (!found) throw new Error(`assignBoneToCollection: khong co collection ${collectionName}`);
  return next;
}
/** visibleBones(collections, allBoneNames) — xuong dang hien (collection visible). */
export function visibleBones(collections, allBoneNames) {
  const visible = new Set();
  for (const c of collections || []) {
    if (c.visible === false) continue;
    for (const b of c.bones || []) visible.add(b);
  }
  const listed = (allBoneNames || []).filter((b) => visible.has(b));
  return { visible: listed, count: listed.length, hidden: (allBoneNames || []).filter((b) => !visible.has(b)) };
}

// --- Multi-Bone Selection (51) -----------------------------------------------------
/** createSelection() — {selected: []} (thu tu chon duoc giu). */
export function createSelection() { return { selected: [] }; }
export function selectBones(selection, boneNames, opts = {}) {
  if (!selection || !Array.isArray(selection.selected)) throw new Error('selectBones: selection khong hop le');
  const next = { selected: opts.additive ? [...selection.selected] : [] };
  for (const b of boneNames || []) {
    if (typeof b !== 'string' || b === '') continue;
    if (!next.selected.includes(b)) next.selected.push(b);
  }
  return next;
}
export function deselectBones(selection, boneNames) {
  if (!selection || !Array.isArray(selection.selected)) throw new Error('deselectBones: selection khong hop le');
  const drop = new Set(boneNames || []);
  return { selected: selection.selected.filter((b) => !drop.has(b)) };
}
export function invertSelection(selection, allBoneNames) {
  if (!selection || !Array.isArray(selection.selected)) throw new Error('invertSelection: selection khong hop le');
  const sel = new Set(selection.selected);
  return { selected: (allBoneNames || []).filter((b) => !sel.has(b)) };
}
export function selectGroup(selection, group, opts = {}) {
  if (!group || !Array.isArray(group.bones)) throw new Error('selectGroup: group khong hop le');
  return selectBones(selection, group.bones, opts);
}
export function selectCollection(selection, collection, opts = {}) {
  if (!collection || !Array.isArray(collection.bones)) throw new Error('selectCollection: collection khong hop le');
  return selectBones(selection, collection.bones, opts);
}
export function selectionStats(selection, allBoneNames) {
  const sel = selection?.selected || [];
  return { count: sel.length, total: (allBoneNames || []).length, bones: [...sel] };
}

// --- Humanoid Classification (73) --------------------------------------------------
function sideOf(name) {
  if (/_L$|_left$|^left/i.test(name)) return 'L';
  if (/_R$|_right$|^right/i.test(name)) return 'R';
  return 'C';
}
function limbSides(names, pattern) {
  const sides = new Set();
  for (const n of names) {
    if (pattern.test(n)) sides.add(sideOf(n));
  }
  return [...sides].filter((s) => s !== 'C');
}
/**
 * classifyRig(profile) — phan loai rig tu ten/cau truc xuong (khong can mesh).
 * Tra {type: 'humanoid'|'quadruped'|'creature'|'unknown', score,
 *   evidence: {hasHead, hasSpine, hasNeck, arms, legs, armSides, legSides,
 *   hasWing, hasTail, hasHorn, extraArms}, boneCount, heightM}.
 */
export function classifyRig(profile) {
  checkProfile(profile);
  const names = profile.bones.map((b) => b.name);
  const lower = names.map((n) => n.toLowerCase());
  const has = (re) => lower.some((n) => re.test(n));
  const hasHead = has(/head/);
  const hasSpine = has(/spine|chest/);
  const hasNeck = has(/neck/);
  // Tay: dem SO xuong upperArm (quai co 2 cap tay -> 4).
  const armCount = lower.filter((n) => /upperarm/i.test(n)).length;
  const armSides = limbSides(names, /upperarm/i);
  // Chan: nhom theo tien to (front/hind/upper) + side.
  const legKeys = new Set();
  for (const n of names) {
    const m = n.match(/^(front|hind|upper)?leg/i) || n.match(/^upperleg/i);
    if (/upperleg/i.test(n) || /^(front|hind)upperleg/i.test(n)) {
      const prefix = (/^(front|hind)/i.exec(n) || [])[1] || '';
      legKeys.add(`${prefix}:${sideOf(n)}`);
    }
  }
  const legCount = legKeys.size;
  const hasHand = has(/hand/);
  const hasFoot = has(/foot/);
  const hasWing = has(/wing/);
  const hasTail = has(/tail/);
  const hasHorn = has(/horn/);
  const extraArms = armCount > 2;
  let score = 0;
  if (hasHead) score += 0.2;
  if (hasSpine) score += 0.15;
  if (hasNeck) score += 0.05;
  if (armCount === 2) score += 0.25;
  else if (armCount > 0) score += 0.1;
  if (legCount === 2) score += 0.25;
  else if (legCount > 0) score += 0.1;
  if (hasHand && hasFoot) score += 0.1;
  score = Math.min(1, score);
  let type = 'unknown';
  if (armCount === 2 && legCount === 2 && hasHead && hasSpine && !hasWing && !hasTail) type = 'humanoid';
  else if (legCount === 4 && armCount === 0) type = 'quadruped';
  else if (score >= 0.5) type = 'creature';
  return {
    type,
    score: +score.toFixed(3),
    evidence: {
      hasHead, hasSpine, hasNeck, arms: armCount, legs: legCount,
      armSides, legSides: [...legKeys], hasWing, hasTail, hasHorn, extraArms,
      hasHand, hasFoot,
    },
    boneCount: names.length,
    heightM: Number.isFinite(profile.heightM) ? profile.heightM : null,
  };
}

// --- Mesh helpers ------------------------------------------------------------------
/** meshPositions(mesh) — [[x,y,z],...] (chap nhan mang long hoac Float32Array phang). */
export function meshPositions(mesh) {
  if (!mesh || mesh.positions == null) throw new Error('mesh-topology: mesh can positions');
  const p = mesh.positions;
  if (Array.isArray(p) && p.length > 0 && Array.isArray(p[0])) {
    return p.map((v) => checkVec(v, 'mesh vertex'));
  }
  if (Array.isArray(p) || ArrayBuffer.isView(p)) {
    if (p.length % 3 !== 0) throw new Error('mesh-topology: positions phang phai co do dai chia het cho 3');
    const out = [];
    for (let i = 0; i < p.length; i += 3) out.push([p[i], p[i + 1], p[i + 2]]);
    return out;
  }
  throw new Error('mesh-topology: positions khong dung dinh dang');
}
/** meshTriangles(mesh) — [[a,b,c],...] hoac null khi khong co indices. */
export function meshTriangles(mesh) {
  if (!mesh || mesh.indices == null) return null;
  const idx = mesh.indices;
  if (!Array.isArray(idx) && !ArrayBuffer.isView(idx)) throw new Error('mesh-topology: indices khong dung dinh dang');
  if (idx.length % 3 !== 0) throw new Error('mesh-topology: indices phai co do dai chia het cho 3');
  const out = [];
  for (let i = 0; i < idx.length; i += 3) out.push([idx[i], idx[i + 1], idx[i + 2]]);
  return out;
}
function triArea(a, b, c) {
  return len(cross(sub(b, a), sub(c, a))) / 2;
}
function pointSegmentDistance(p, a, b) {
  const ab = sub(b, a);
  const denom = dot(ab, ab);
  const t = denom < 1e-12 ? 0 : clamp(dot(sub(p, a), ab) / denom, 0, 1);
  return { dist: dist(p, add(a, scaleV(ab, t))), t };
}

// --- Character Topology Analysis (74) ----------------------------------------------
/**
 * analyzeTopology(mesh) — do topology that tu vertices + triangles:
 * V/E/F, canh bien (1 tam giac), canh non-manifold (>2), tam giac suy bien
 * (dien tich ~0), dac trung Euler, genus (neu kin), watertight?
 */
export function analyzeTopology(mesh) {
  const positions = meshPositions(mesh);
  const tris = meshTriangles(mesh);
  const V = positions.length;
  if (!tris) {
    return {
      vertexCount: V, triangleCount: 0, edgeCount: 0,
      boundaryEdges: 0, nonManifoldEdges: 0, degenerateTriangles: 0,
      eulerCharacteristic: null, genus: null, watertight: false,
      warnings: ['khong co indices — khong phan tich duoc canh/tam giac'],
    };
  }
  const F = tris.length;
  const edgeCount = new Map();
  let degenerate = 0;
  for (const [a, b, c] of tris) {
    if (a < 0 || b < 0 || c < 0 || a >= V || b >= V || c >= V) {
      throw new Error('analyzeTopology: indices vuot ngoai so vertex');
    }
    if (triArea(positions[a], positions[b], positions[c]) < 1e-12) degenerate++;
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      const key = u < v ? `${u}_${v}` : `${v}_${u}`;
      edgeCount.set(key, (edgeCount.get(key) || 0) + 1);
    }
  }
  const E = edgeCount.size;
  let boundary = 0, nonManifold = 0;
  for (const n of edgeCount.values()) {
    if (n === 1) boundary++;
    else if (n > 2) nonManifold++;
  }
  const euler = V - E + F;
  const watertight = boundary === 0 && nonManifold === 0 && degenerate === 0;
  const genus = watertight ? (2 - euler) / 2 : null;
  const warnings = [];
  if (boundary > 0) warnings.push(`${boundary} canh bien (mesh ho)`);
  if (nonManifold > 0) warnings.push(`${nonManifold} canh non-manifold`);
  if (degenerate > 0) warnings.push(`${degenerate} tam giac suy bien (dien tich ~0)`);
  return {
    vertexCount: V, triangleCount: F, edgeCount: E,
    boundaryEdges: boundary, nonManifoldEdges: nonManifold,
    degenerateTriangles: degenerate,
    eulerCharacteristic: euler, genus, watertight, warnings,
  };
}

// --- Mesh Shape Analysis (75) ---------------------------------------------------------
/**
 * analyzeMeshShape(mesh) — hinh dang that: bbox, tam, dien tich be mat,
 * the tich (signed tetra), truc dai nhat + ti le keo dai.
 */
export function analyzeMeshShape(mesh) {
  const positions = meshPositions(mesh);
  const tris = meshTriangles(mesh);
  if (positions.length === 0) throw new Error('analyzeMeshShape: mesh khong co vertex');
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const centroid = [0, 0, 0];
  for (const p of positions) {
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i], p[i]);
      max[i] = Math.max(max[i], p[i]);
      centroid[i] += p[i];
    }
  }
  for (let i = 0; i < 3; i++) centroid[i] /= positions.length;
  const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  const center = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  let surfaceArea = 0, volume = 0;
  if (tris) {
    for (const [a, b, c] of tris) {
      const pa = positions[a], pb = positions[b], pc = positions[c];
      surfaceArea += triArea(pa, pb, pc);
      // The tich signed: V = sum dot(a, cross(b, c)) / 6.
      volume += dot(pa, cross(pb, pc)) / 6;
    }
  }
  const sorted = [...size].sort((a, b) => b - a);
  const longestAxis = size.indexOf(sorted[0]);
  const elongation = sorted[2] > 1e-12 ? sorted[0] / sorted[2] : Infinity;
  return {
    vertexCount: positions.length,
    triangleCount: tris ? tris.length : 0,
    bbox: { min, max, size, center },
    centroid: centroid.map((v) => +v.toFixed(6)),
    surfaceArea: +surfaceArea.toFixed(6),
    volume: +Math.abs(volume).toFixed(6),
    volumeSigned: +volume.toFixed(6),
    longestAxis,
    longestSize: sorted[0],
    elongation: Number.isFinite(elongation) ? +elongation.toFixed(3) : null,
  };
}

// --- Character Symmetry Detection (76) --------------------------------------------------
/**
 * detectSymmetry(mesh, opts) — diem doi xung guong qua mat phang.
 * plane 'x'|'y'|'z' (mac dinh 'x', tam = bbox center). Moi vertex duoc
 * guong roi tim vertex gan nhat; match neu cach nhau <= tolerance (m).
 * Tra {plane, center, score (0..1), meanDistanceM, matchedCount, totalCount,
 *   symmetric}. O(n^2), dung cho mesh <= ~2000 vertex (qua thi lay mau).
 */
export function detectSymmetry(mesh, opts = {}) {
  const positions = meshPositions(mesh);
  const plane = opts.plane || 'x';
  const axis = { x: 0, y: 1, z: 2 }[plane];
  if (axis === undefined) throw new Error("detectSymmetry: plane phai la 'x', 'y' hoac 'z'");
  const tolerance = Number.isFinite(opts.tolerance) ? opts.tolerance : 0.005;
  const maxSample = Number.isFinite(opts.maxSample) ? opts.maxSample : 2000;
  const shape = analyzeMeshShape(mesh);
  const center = shape.bbox.center[axis];
  let sample = positions;
  if (positions.length > maxSample) {
    const step = positions.length / maxSample;
    sample = [];
    for (let i = 0; i < positions.length; i += step) sample.push(positions[Math.floor(i)]);
  }
  let matched = 0;
  let sumDist = 0;
  for (const p of sample) {
    const mirrored = [...p];
    mirrored[axis] = 2 * center - p[axis];
    let best = Infinity;
    for (const q of positions) {
      const d = dist(mirrored, q);
      if (d < best) best = d;
      if (best <= tolerance) break;
    }
    sumDist += best;
    if (best <= tolerance) matched++;
  }
  const total = sample.length;
  const score = total === 0 ? 0 : matched / total;
  return {
    plane,
    center: +center.toFixed(6),
    score: +score.toFixed(4),
    meanDistanceM: +(sumDist / Math.max(1, total)).toFixed(6),
    matchedCount: matched,
    totalCount: total,
    toleranceM: tolerance,
    symmetric: score >= 0.95,
  };
}

// --- Bone segments (dung chung cho deform group + skin) ------------------------------
/**
 * boneSegments(profile, scaleMap) — [{bone, head, tail, lengthM}] o pose nghi.
 * tail = dau xuong con dau tien; xuong la: head + huong offset * lengthM.
 */
export function boneSegments(profile, scaleMap = {}) {
  checkProfile(profile);
  const rest = restWorldPositions69(profile, scaleMap);
  const children = new Map();
  for (const b of profile.bones) {
    if (b.parent && !children.has(b.parent)) children.set(b.parent, b);
  }
  return profile.bones.map((b) => {
    const head = [...rest[b.name]];
    let tail;
    const child = children.get(b.name);
    if (child) {
      tail = [...rest[child.name]];
    } else {
      const dir = len(b.pos) > 1e-12 ? norm([...b.pos]) : [0, 1, 0];
      const L = Number.isFinite(b.lengthM) && b.lengthM > 0 ? b.lengthM : 0.1;
      tail = add(head, scaleV(dir, L));
    }
    return { bone: b.name, head, tail, lengthM: dist(head, tail) };
  });
}

// --- Generate Rig Deform Groups (135) ---------------------------------------------------
/**
 * generateDeformGroups(profile, mesh, opts) — deform group cho moi xuong
 * deform (tru xuong control/helper theo ten). Khong co mesh: group chi co
 * ten xuong + bone. Co mesh: moi vertex gan vao group cua doan xuong gan
 * nhat; tra vertexCount + coverage (ti le vertex duoc gan).
 */
export function generateDeformGroups(profile, mesh = null, opts = {}) {
  checkProfile(profile);
  const isControlName = (n) => /^(ctrl|control|ik_|fk_|pole|target|helper)/i.test(n) || /twist|pole/i.test(n);
  const deformBones = profile.bones.filter((b) => !isControlName(b.name));
  const segments = boneSegments(profile, opts.scaleMap || {});
  const segByBone = new Map(segments.map((s) => [s.bone, s]));
  const groups = deformBones.map((b) => ({ name: `${b.name}_deform`, bone: b.name, vertexIndices: [], vertexCount: 0 }));
  const groupByBone = new Map(groups.map((g) => [g.bone, g]));
  let coverage = null;
  if (mesh) {
    const positions = meshPositions(mesh);
    let assigned = 0;
    for (let vi = 0; vi < positions.length; vi++) {
      let best = null, bestD = Infinity;
      for (const b of deformBones) {
        const seg = segByBone.get(b.name);
        if (!seg) continue;
        const d = pointSegmentDistance(positions[vi], seg.head, seg.tail).dist;
        if (d < bestD) { bestD = d; best = b.name; }
      }
      if (best) {
        groupByBone.get(best).vertexIndices.push(vi);
        assigned++;
      }
    }
    for (const g of groups) g.vertexCount = g.vertexIndices.length;
    coverage = positions.length === 0 ? 0 : assigned / positions.length;
  }
  return { groups, deformBoneCount: deformBones.length, coverage, controlBonesSkipped: profile.bones.length - deformBones.length };
}

// --- Auto Weight Generation (178) + Auto Skin Binding (177) -------------------------
/**
 * generateSkinWeights(mesh, profile, opts) — weight theo khoang cach
 * diem-doan xuong: w = 1/(d+eps)^power, giu toi da maxInfluences xuong gan
 * nhat, chuan hoa tong = 1. Chi xet xuong trong maxDistance (mac dinh
 * 0.35 m); vertex xa hon thi gan xuong gan nhat (weight 1) + ghi
 * unassigned neu > maxDistance.
 * Tra {weights: [{joints:[boneIdx...], weights:[...]}], joints:[ten...],
 *   unassigned, maxInfluencesUsed}.
 */
export function generateSkinWeights(mesh, profile, opts = {}) {
  checkProfile(profile);
  const positions = meshPositions(mesh);
  const segments = boneSegments(profile, opts.scaleMap || {});
  const maxInfluences = opts.maxInfluences || 4;
  const eps = Number.isFinite(opts.eps) ? opts.eps : 0.02;
  const power = Number.isFinite(opts.power) ? opts.power : 2;
  const maxDistance = Number.isFinite(opts.maxDistance) ? opts.maxDistance : 0.35;
  const jointNames = segments.map((s) => s.bone);
  const weights = [];
  let unassigned = 0;
  let maxUsed = 0;
  for (const p of positions) {
    const scored = segments.map((seg, i) => ({ i, d: pointSegmentDistance(p, seg.head, seg.tail).dist }));
    scored.sort((a, b) => a.d - b.d);
    if (scored[0].d > maxDistance) unassigned++;
    const near = scored.filter((s) => s.d <= maxDistance).slice(0, maxInfluences);
    const picked = near.length > 0 ? near : [scored[0]];
    const raw = picked.map((s) => 1 / Math.pow(s.d + eps, power));
    const sum = raw.reduce((a, b) => a + b, 0);
    const joints = picked.map((s) => s.i);
    const w = raw.map((v) => v / sum);
    weights.push({ joints, weights: w });
    maxUsed = Math.max(maxUsed, joints.length);
  }
  return { weights, joints: jointNames, unassigned, maxInfluencesUsed: maxUsed, vertexCount: positions.length };
}
/**
 * autoSkinBind(mesh, profile, opts) (177) — bind mesh vao skeleton:
 * {joints, bindPositions (vi tri world nghi cua moi xuong), weights,
 *  unassigned, vertexCount}. Bind matrix o day la vi tri nghi (khong phai
 *  mat4 day du — du de skin linear-blend o muc rig).
 */
export function autoSkinBind(mesh, profile, opts = {}) {
  const gen = generateSkinWeights(mesh, profile, opts);
  const rest = restWorldPositions69(profile, opts.scaleMap || {});
  const bindPositions = {};
  for (const b of profile.bones) bindPositions[b.name] = [...rest[b.name]];
  return {
    bound: true,
    joints: gen.joints,
    bindPositions,
    weights: gen.weights,
    unassigned: gen.unassigned,
    maxInfluencesUsed: gen.maxInfluencesUsed,
    vertexCount: gen.vertexCount,
    boneCount: profile.bones.length,
  };
}
/** skinVertexWeights(skinning, vi) — {joints:[ten...], weights:[...]}. */
export function skinVertexWeights(skinning, vi) {
  if (!skinning || !Array.isArray(skinning.weights) || vi < 0 || vi >= skinning.weights.length) {
    throw new Error('skinVertexWeights: vi ngoai pham vi');
  }
  const w = skinning.weights[vi];
  return { joints: w.joints.map((i) => skinning.joints[i]), weights: [...w.weights] };
}
/**
 * applySkinning(mesh, skinning, posedPositions) — linear-blend skinning:
 * posedPositions: {boneName: {pos:[x,y,z] (vi tri world cua dau xuong),
 *   rot: mat3 world}} o pose hien tai; restPositions: tu bindPositions.
 * Vi tri vertex moi = sum w_i * (R_i * (p - restHead_i) + posedHead_i).
 * Tra {positions: [[x,y,z],...]}.
 */
export function applySkinning(mesh, skinning, posedPositions) {
  const positions = meshPositions(mesh);
  const rest = skinning.bindPositions;
  if (!rest) throw new Error('applySkinning: skinning thieu bindPositions');
  const segments = null; // khong can segment o day
  void segments;
  const out = [];
  for (let vi = 0; vi < positions.length; vi++) {
    const w = skinning.weights[vi];
    const p = positions[vi];
    const acc = [0, 0, 0];
    for (let k = 0; k < w.joints.length; k++) {
      const boneName = skinning.joints[w.joints[k]];
      const posed = posedPositions[boneName];
      if (!posed) continue;
      const restHead = rest[boneName];
      const local = sub(p, restHead);
      const rotated = posed.rot ? matVec(posed.rot, local) : local;
      const moved = add(rotated, posed.pos);
      const wk = w.weights[k];
      acc[0] += moved[0] * wk; acc[1] += moved[1] * wk; acc[2] += moved[2] * wk;
    }
    out.push(acc);
  }
  return { positions: out };
}

// --- Auto Weight Cleanup (179) + Normalization (180) ----------------------------------
/**
 * normalizeSkinWeights(skinning) (180) — moi vertex tong weight = 1.
 * Tra {skinning, maxDeviationBefore, maxDeviationAfter} (do that).
 */
export function normalizeSkinWeights(skinning) {
  if (!skinning || !Array.isArray(skinning.weights)) throw new Error('normalizeSkinWeights: skinning khong hop le');
  let maxBefore = 0, maxAfter = 0;
  const weights = skinning.weights.map((w) => {
    const sum = w.weights.reduce((a, b) => a + b, 0);
    maxBefore = Math.max(maxBefore, Math.abs(sum - 1));
    if (sum < 1e-12) return { joints: [...w.joints], weights: w.weights.map(() => 0) };
    const nw = w.weights.map((v) => v / sum);
    const sum2 = nw.reduce((a, b) => a + b, 0);
    maxAfter = Math.max(maxAfter, Math.abs(sum2 - 1));
    return { joints: [...w.joints], weights: nw };
  });
  return { skinning: { ...deepCloneJson(skinning), weights }, maxDeviationBefore: maxBefore, maxDeviationAfter: maxAfter };
}
/**
 * cleanupSkinWeights(skinning, opts) (179) — bo weight < minWeight, gioi han
 * maxInfluences, roi chuan hoa lai. Tra {skinning, removedWeights,
 *   removedVertices (so vertex mat het weight -> gan lai xuong gan nhat),
 *   maxInfluencesAfter}.
 */
export function cleanupSkinWeights(skinning, opts = {}) {
  if (!skinning || !Array.isArray(skinning.weights)) throw new Error('cleanupSkinWeights: skinning khong hop le');
  const minWeight = Number.isFinite(opts.minWeight) ? opts.minWeight : 0.01;
  const maxInfluences = Number.isFinite(opts.maxInfluences) ? opts.maxInfluences : 4;
  let removed = 0;
  let maxAfter = 0;
  const weights = skinning.weights.map((w) => {
    let pairs = w.joints.map((j, k) => ({ j, w: w.weights[k] })).filter((p) => p.w >= minWeight);
    removed += w.joints.length - pairs.length;
    pairs.sort((a, b) => b.w - a.w);
    if (pairs.length > maxInfluences) {
      removed += pairs.length - maxInfluences;
      pairs = pairs.slice(0, maxInfluences);
    }
    if (pairs.length === 0) {
      // Vertex mat het weight: giu lai influence manh nhat goc.
      let bi = 0;
      for (let k = 1; k < w.weights.length; k++) if (w.weights[k] > w.weights[bi]) bi = k;
      pairs = [{ j: w.joints[bi], w: 1 }];
    }
    const sum = pairs.reduce((a, p) => a + p.w, 0);
    maxAfter = Math.max(maxAfter, pairs.length);
    return { joints: pairs.map((p) => p.j), weights: pairs.map((p) => p.w / sum) };
  });
  return {
    skinning: { ...deepCloneJson(skinning), weights },
    removedWeights: removed,
    maxInfluencesAfter: maxAfter,
  };
}

// --- Multiple Armature Binding (653) ------------------------------------------------------
/**
 * bindMultipleArmatures(mesh, armatures, opts) — 1 mesh bind dong thoi nhieu
 * armature: armatures = [{profile, skinning, posedPositions, influence}]
 * (influence: so 0..1 hoac array theo vertex). Vi tri cuoi = trung binh co
 * trong so cua skinning tung armature (tong influence chuan hoa = 1).
 * Tra {positions, perArmature: [{positions, influence}], totalInfluence}.
 */
export function bindMultipleArmatures(mesh, armatures, opts = {}) {
  const positions = meshPositions(mesh);
  if (!Array.isArray(armatures) || armatures.length === 0) {
    throw new Error('bindMultipleArmatures: can it nhat 1 armature');
  }
  const perArmature = [];
  let totalInfluence = 0;
  for (const arm of armatures) {
    if (!arm || !arm.skinning || !arm.posedPositions) {
      throw new Error('bindMultipleArmatures: armature can skinning + posedPositions');
    }
    const skinned = applySkinning(mesh, arm.skinning, arm.posedPositions);
    const influence = Number.isFinite(arm.influence) ? arm.influence : 1;
    totalInfluence += influence;
    perArmature.push({ positions: skinned.positions, influence });
  }
  if (totalInfluence < 1e-12) throw new Error('bindMultipleArmatures: tong influence ~0');
  const out = positions.map((_, vi) => {
    const acc = [0, 0, 0];
    for (const pa of perArmature) {
      const w = pa.influence / totalInfluence;
      acc[0] += pa.positions[vi][0] * w;
      acc[1] += pa.positions[vi][1] * w;
      acc[2] += pa.positions[vi][2] * w;
    }
    return acc;
  });
  return { positions: out, perArmature, totalInfluence, armatureCount: armatures.length };
}

// --- Edit Mode (1162) --------------------------------------------------------------------
/**
 * createEditSession(profile) — mode 'edit': sua rest pose (vi tri/do dai/
 * roll cua xuong) khac voi mode 'fk'/'ik' (chi sua pose). Session la du lieu
 * thuan, khong mutate profile goc.
 */
export function createEditSession(profile) {
  checkProfile(profile);
  return { mode: 'edit', profile: deepCloneJson(profile), edits: [] };
}
/**
 * editBoneRest(session, boneName, changes) — changes: {pos?, lengthM?,
 * rollDeg?}. Validate: pos [x,y,z] huu han, lengthM > 0. Tra session moi.
 */
export function editBoneRest(session, boneName, changes = {}) {
  if (!session || session.mode !== 'edit' || !session.profile) {
    throw new Error('editBoneRest: can edit session (mode edit)');
  }
  const byName = new Map(session.profile.bones.map((b) => [b.name, b]));
  if (!byName.has(boneName)) throw new Error(`editBoneRest: khong co xuong ${boneName}`);
  if (changes.pos !== undefined) checkVec(changes.pos, 'changes.pos');
  if (changes.lengthM !== undefined && !(Number.isFinite(changes.lengthM) && changes.lengthM > 0)) {
    throw new Error('editBoneRest: lengthM phai > 0');
  }
  if (changes.rollDeg !== undefined && !Number.isFinite(changes.rollDeg)) {
    throw new Error('editBoneRest: rollDeg phai la so');
  }
  const next = deepCloneJson(session);
  const bone = next.profile.bones.find((b) => b.name === boneName);
  if (changes.pos !== undefined) bone.pos = [...changes.pos];
  if (changes.lengthM !== undefined) bone.lengthM = changes.lengthM;
  if (changes.rollDeg !== undefined) bone.rollDeg = changes.rollDeg;
  next.edits.push({ bone: boneName, changes: deepCloneJson(changes) });
  return next;
}
/** validateEditSession(session) — {ok, errors[]} (trung ten xuong, length <= 0...). */
export function validateEditSession(session) {
  const errors = [];
  if (!session || session.mode !== 'edit' || !session.profile) {
    return { ok: false, errors: ['khong phai edit session'] };
  }
  const seen = new Set();
  for (const b of session.profile.bones || []) {
    if (!b.name || typeof b.name !== 'string') errors.push('xuong thieu ten');
    else if (seen.has(b.name)) errors.push(`trung ten xuong: ${b.name}`);
    else seen.add(b.name);
    if (!Array.isArray(b.pos) || b.pos.length !== 3 || !b.pos.every(Number.isFinite)) {
      errors.push(`xuong ${b.name}: pos khong hop le`);
    }
    if (Number.isFinite(b.lengthM) && b.lengthM <= 0) errors.push(`xuong ${b.name}: lengthM <= 0`);
    if (b.parent && !seen.has(b.parent) && !session.profile.bones.some((x) => x.name === b.parent)) {
      errors.push(`xuong ${b.name}: parent ${b.parent} khong ton tai`);
    }
  }
  return { ok: errors.length === 0, errors };
}
/**
 * applyEditSession(session) — tra {profile (moi, da sua), changedBones,
 * restHeightM (chieu cao nghi moi), editCount}. Khong doi profile goc.
 */
export function applyEditSession(session) {
  const v = validateEditSession(session);
  if (!v.ok) throw new Error(`applyEditSession: session khong hop le: ${v.errors.join('; ')}`);
  const profile = deepCloneJson(session.profile);
  const rest = restWorldPositions69(profile);
  const ys = Object.values(rest).map((p) => p[1]);
  const restHeightM = Math.max(...ys) - Math.min(...ys);
  return {
    profile,
    changedBones: [...new Set(session.edits.map((e) => e.bone))],
    restHeightM: +restHeightM.toFixed(4),
    editCount: session.edits.length,
  };
}

// --- Camera View (1909) --------------------------------------------------------------------
/** createCameraViewStore() — {views: {}}. */
export function createCameraViewStore() { return { views: {} }; }
/**
 * saveCameraView(store, name, view) — view: {position, target, up?, fov?}.
 * Tra store moi.
 */
export function saveCameraView(store, name, view) {
  if (!store || typeof store.views !== 'object') throw new Error('saveCameraView: store khong hop le');
  if (typeof name !== 'string' || name === '') throw new Error('saveCameraView: can ten view');
  if (!view || !view.position || !view.target) throw new Error('saveCameraView: view can position + target');
  const next = deepCloneJson(store);
  next.views[name] = {
    position: checkVec(view.position, 'view.position'),
    target: checkVec(view.target, 'view.target'),
    up: view.up ? checkVec(view.up, 'view.up') : [0, 1, 0],
    fov: Number.isFinite(view.fov) ? view.fov : 45,
  };
  return next;
}
export function getCameraView(store, name) {
  const v = store?.views?.[name];
  return v ? deepCloneJson(v) : null;
}
export function listCameraViews(store) {
  return Object.keys(store?.views || {}).sort();
}
export function deleteCameraView(store, name) {
  if (!store || typeof store.views !== 'object') throw new Error('deleteCameraView: store khong hop le');
  const next = deepCloneJson(store);
  delete next.views[name];
  return next;
}
/**
 * cameraViewPresets(heightM) — preset front/side/top/back/three-quarter/
 * perspective tinh tu chieu cao rig (don vi met). Tra {name: view}.
 */
export function cameraViewPresets(heightM = 1.8) {
  const h = Number.isFinite(heightM) && heightM > 0 ? heightM : 1.8;
  const mid = h * 0.55;
  const d = h * 1.6;
  const base = { target: [0, mid, 0], up: [0, 1, 0], fov: 45 };
  return {
    front: { ...base, position: [0, mid, d] },
    back: { ...base, position: [0, mid, -d] },
    side: { ...base, position: [d, mid, 0] },
    top: { ...base, position: [0, h * 2.2, 0.001], up: [0, 0, -1] },
    'three-quarter': { ...base, position: [h, h * 0.8, h] },
    perspective: { ...base, position: [h * 0.9, h * 0.75, h * 1.1], fov: 50 },
  };
}
/** applyCameraView(view) — tra camera state {position, target, up, fov} de dung. */
export function applyCameraView(view) {
  if (!view || !view.position || !view.target) throw new Error('applyCameraView: view can position + target');
  return {
    position: checkVec(view.position, 'view.position'),
    target: checkVec(view.target, 'view.target'),
    up: view.up ? checkVec(view.up, 'view.up') : [0, 1, 0],
    fov: Number.isFinite(view.fov) ? view.fov : 45,
  };
}

// --- Local Axis (1918) -----------------------------------------------------------------------
/**
 * boneLocalAxes(profile, boneName, pose) — truc local XYZ cua xuong theo
 * he world: Y = huong xuong (dau -> duoi), X = vuong goc Y (uu tien nam
 * ngang), Z = X x Y. Tra {x, y, z, orthonormal (do lech lon nhat khoi
 * truc chuan, ~0), boneDir}.
 */
export function boneLocalAxes(profile, boneName, pose = {}) {
  checkProfile(profile);
  const fk = computeFkWorld69(profile, pose);
  const byName = new Map(profile.bones.map((b) => [b.name, b]));
  const bone = byName.get(boneName);
  if (!bone) throw new Error(`boneLocalAxes: khong co xuong ${boneName}`);
  const head = fk.pos[boneName];
  const child = profile.bones.find((b) => b.parent === boneName);
  let dir;
  if (child) {
    dir = norm(sub(fk.pos[child.name], head));
  } else {
    // Xuong la: huong = worldRot * huong offset goc.
    const localDir = len(bone.pos) > 1e-12 ? norm([...bone.pos]) : [0, 1, 0];
    dir = norm(matVec(fk.rot[boneName], localDir));
  }
  if (len(dir) < 1e-9) throw new Error(`boneLocalAxes: khong tinh duoc huong xuong ${boneName}`);
  const y = [...dir];
  let ref = [0, 0, 1];
  if (Math.abs(dot(ref, y)) > 0.9) ref = [1, 0, 0];
  const x = norm(cross(ref, y));
  const z = cross(x, y);
  const dev = Math.max(
    Math.abs(dot(x, y)), Math.abs(dot(y, z)), Math.abs(dot(z, x)),
    Math.abs(len(x) - 1), Math.abs(len(y) - 1), Math.abs(len(z) - 1),
  );
  return { x, y, z, boneDir: y, orthonormalDeviation: dev };
}

// --- Control Only View (1933) ------------------------------------------------------------------
/**
 * filterControlOnlyView(objects, opts) — loc viewport chi hien control:
 * objects: [{id, kind}] kind: 'mesh'|'bone'|'control'|'helper'|'prop'|
 * 'grid'|'light'. opts.keepGrid: giu lai grid. Tra {visible, hidden, counts}.
 */
export function filterControlOnlyView(objects, opts = {}) {
  if (!Array.isArray(objects)) throw new Error('filterControlOnlyView: objects phai la array');
  const visible = [], hidden = [];
  for (const o of objects) {
    const keep = o.kind === 'control' || (opts.keepGrid && o.kind === 'grid');
    (keep ? visible : hidden).push(o);
  }
  return {
    visible, hidden,
    counts: { visible: visible.length, hidden: hidden.length, controls: visible.filter((o) => o.kind === 'control').length },
  };
}

// --- Rig Comparison View (1935) ------------------------------------------------------------------
/**
 * compareRigs(profileA, profileB, opts) — so sanh 2 rig: so xuong, xuong
 * chung/rieng, chieu cao, do dai tung xuong chung, lech goc khop (neu co
 * poseA/poseB). Tra them layout side-by-side de hien 2 viewport.
 */
export function compareRigs(profileA, profileB, opts = {}) {
  checkProfile(profileA);
  checkProfile(profileB);
  const namesA = profileA.bones.map((b) => b.name);
  const namesB = profileB.bones.map((b) => b.name);
  const setA = new Set(namesA), setB = new Set(namesB);
  const common = namesA.filter((n) => setB.has(n));
  const onlyInA = namesA.filter((n) => !setB.has(n));
  const onlyInB = namesB.filter((n) => !setA.has(n));
  const restA = restWorldPositions69(profileA);
  const restB = restWorldPositions69(profileB);
  const heightA = Math.max(...Object.values(restA).map((p) => p[1])) - Math.min(...Object.values(restA).map((p) => p[1]));
  const heightB = Math.max(...Object.values(restB).map((p) => p[1])) - Math.min(...Object.values(restB).map((p) => p[1]));
  const lenA = new Map(profileA.bones.map((b) => [b.name, b.lengthM]));
  const lenB = new Map(profileB.bones.map((b) => [b.name, b.lengthM]));
  const perBoneLengthDiff = [];
  for (const n of common) {
    const a = lenA.get(n), b = lenB.get(n);
    if (Number.isFinite(a) && Number.isFinite(b)) {
      perBoneLengthDiff.push({ bone: n, lenA: a, lenB: b, diffM: +(b - a).toFixed(4) });
    }
  }
  const diffs = perBoneLengthDiff.map((d) => Math.abs(d.diffM));
  const maxLengthDiffM = diffs.length ? Math.max(...diffs) : 0;
  const meanLengthDiffM = diffs.length ? diffs.reduce((x, y) => x + y, 0) / diffs.length : 0;
  let jointAngleDiff = null;
  if (opts.poseA && opts.poseB) {
    const fa = computeFkWorld69(profileA, opts.poseA);
    const fb = computeFkWorld69(profileB, opts.poseB);
    const perBone = [];
    for (const n of common) {
      const childA = profileA.bones.find((b) => b.parent === n);
      const childB = profileB.bones.find((b) => b.parent === n);
      if (!childA || !childB) continue;
      const dirA = norm(sub(fa.pos[childA.name], fa.pos[n]));
      const dirB = norm(sub(fb.pos[childB.name], fb.pos[n]));
      perBone.push({ bone: n, angleDiffDeg: +angleBetweenDeg(dirA, dirB).toFixed(3) });
    }
    const max = perBone.length ? Math.max(...perBone.map((p) => p.angleDiffDeg)) : 0;
    jointAngleDiff = { perBone, maxAngleDiffDeg: max };
  }
  return {
    boneCountA: namesA.length,
    boneCountB: namesB.length,
    commonBones: common,
    onlyInA,
    onlyInB,
    heightA: +heightA.toFixed(4),
    heightB: +heightB.toFixed(4),
    heightDiffM: +(heightB - heightA).toFixed(4),
    perBoneLengthDiff,
    maxLengthDiffM: +maxLengthDiffM.toFixed(4),
    meanLengthDiffM: +meanLengthDiffM.toFixed(4),
    jointAngleDiff,
    layout: {
      mode: 'side-by-side',
      viewports: [
        { profileId: profileA.id || 'A', camera: 'front' },
        { profileId: profileB.id || 'B', camera: 'front' },
      ],
    },
  };
}

// --- Bone trees (1942 / 1943 / 1946) ---------------------------------------------------------------
function buildNestedTree(bones) {
  const nodes = new Map(bones.map((b) => [b.name, { name: b.name, children: [] }]));
  const roots = [];
  for (const b of bones) {
    const node = nodes.get(b.name);
    if (b.parent && nodes.has(b.parent)) nodes.get(b.parent).children.push(node);
    else roots.push(node);
  }
  return roots;
}
function countTreeNodes(roots) {
  let n = 0;
  const walk = (node) => { n++; for (const c of node.children || []) walk(c); };
  for (const r of roots) walk(r);
  return n;
}
/**
 * buildDeformBoneTree(profile) (1942) — cay xuong deform (tru xuong
 * control/helper theo ten) + danh sach control (IK target/pole).
 */
export function buildDeformBoneTree(profile) {
  checkProfile(profile);
  const isControlName = (n) => /^(ctrl|control|ik_|fk_|pole|target|helper)/i.test(n) || /twist|pole/i.test(n);
  const deformBones = profile.bones.filter((b) => !isControlName(b.name));
  const tree = buildNestedTree(deformBones);
  const controls = [];
  for (const [chainName, chain] of Object.entries(profile.ikChains || {})) {
    controls.push({ name: `${chainName}_target`, kind: 'target', parentBone: chain.effector || chain.end, chain: chainName });
    controls.push({ name: `${chainName}_pole`, kind: 'pole', parentBone: chain.mid || chain.root, chain: chainName });
  }
  for (const b of profile.bones) {
    if (isControlName(b.name)) controls.push({ name: b.name, kind: 'helper-bone', parentBone: b.parent });
  }
  return { tree, deformCount: countTreeNodes(tree), deformBones: deformBones.map((b) => b.name), controls, controlCount: controls.length };
}
/**
 * buildHelperBoneTree(profile) (1943) — cay helper: pole + IK target +
 * xuong twist/helper theo ten, nhom theo kind.
 */
export function buildHelperBoneTree(profile) {
  checkProfile(profile);
  const helpers = [];
  for (const [chainName, chain] of Object.entries(profile.ikChains || {})) {
    helpers.push({ name: `${chainName}_pole`, kind: 'pole', parentBone: chain.mid || chain.root, chain: chainName });
    helpers.push({ name: `${chainName}_target`, kind: 'target', parentBone: chain.effector || chain.end, chain: chainName });
  }
  for (const b of profile.bones) {
    if (/twist|helper/i.test(b.name)) helpers.push({ name: b.name, kind: 'helper-bone', parentBone: b.parent });
  }
  const byKind = {};
  for (const h of helpers) {
    if (!byKind[h.kind]) byKind[h.kind] = [];
    byKind[h.kind].push(h.name);
  }
  return {
    root: { name: 'Helpers', children: Object.entries(byKind).map(([kind, names]) => ({ name: kind, children: names.map((n) => ({ name: n, children: [] })) })) },
    helpers,
    count: helpers.length,
    byKind,
  };
}
/**
 * buildPropRigTree(props) (1946) — cay rig prop: props = [{propName,
 * socketBone, bones: [{name, parent, pos}]}]. Moi prop 1 cay goc socket.
 */
export function buildPropRigTree(props) {
  if (!Array.isArray(props)) throw new Error('buildPropRigTree: props phai la array');
  const out = [];
  for (const p of props) {
    if (!p || typeof p.propName !== 'string' || !Array.isArray(p.bones)) {
      throw new Error('buildPropRigTree: prop can propName + bones[]');
    }
    const tree = buildNestedTree(p.bones);
    out.push({ propName: p.propName, socketBone: p.socketBone || null, tree, boneCount: countTreeNodes(tree) });
  }
  return { props: out, propCount: out.length, totalBones: out.reduce((a, p) => a + p.boneCount, 0) };
}

// --- Sort Bones (1950) --------------------------------------------------------------------------------
/** boneDepth(profile, boneName) — do sau trong cay (root = 0). */
export function boneDepth(profile, boneName) {
  checkProfile(profile);
  const byName = new Map(profile.bones.map((b) => [b.name, b]));
  let d = 0, cur = byName.get(boneName);
  while (cur && cur.parent) { d++; cur = byName.get(cur.parent); }
  return d;
}
function boneRole(name) {
  if (/^(ctrl|control|ik_|fk_|pole|target|helper)/i.test(name) || /twist|pole/i.test(name)) return 'control';
  if (/wing|tail|horn|ear|jaw/i.test(name)) return 'extra';
  return 'deform';
}
/**
 * sortBones(bones, opts) — sap xep xuong: by 'name' (A-Z) | 'type'
 * (deform/control/extra roi ten) | 'depth' (do sau roi ten) | 'length'
 * (lengthM giam dan). Can profile khi by='depth'.
 */
export function sortBones(bones, opts = {}) {
  if (!Array.isArray(bones)) throw new Error('sortBones: bones phai la array');
  const by = opts.by || 'name';
  const arr = [...bones];
  if (by === 'name') return arr.sort((a, b) => a.name.localeCompare(b.name));
  if (by === 'type') {
    const order = { deform: 0, extra: 1, control: 2 };
    return arr.sort((a, b) => (order[boneRole(a.name)] - order[boneRole(b.name)]) || a.name.localeCompare(b.name));
  }
  if (by === 'depth') {
    if (!opts.profile) throw new Error("sortBones by='depth' can opts.profile");
    return arr.sort((a, b) => (boneDepth(opts.profile, a.name) - boneDepth(opts.profile, b.name)) || a.name.localeCompare(b.name));
  }
  if (by === 'length') {
    return arr.sort((a, b) => (b.lengthM || 0) - (a.lengthM || 0) || a.name.localeCompare(b.name));
  }
  throw new Error(`sortBones: by khong ho tro: ${by}`);
}

// --- Audio Lip Sync (1061, envelope-based) ---------------------------------------------------
/**
 * audioEnvelopeToLipSync(samples, opts) — RMS envelope audio -> ham mo.
 * samples: Float32Array/Array am bien [-1, 1] (mono). opts: {sampleRate,
 * fps, maxJawDeg, noiseFloor, saturation, smoothing}. Moi frame: RMS ->
 * jawOpen 0..1 (EMA lam muot), jawDeg = jawOpen * maxJawDeg; lipStretch
 * tu zero-crossing rate (fricative -> mo rong moi).
 * GIOI HAN: envelope-based, KHONG phan biet phoneme (xem header).
 */
export function audioEnvelopeToLipSync(samples, opts = {}) {
  if (!samples || typeof samples.length !== 'number' || samples.length === 0) {
    throw new Error('audioEnvelopeToLipSync: can samples khac rong');
  }
  const sampleRate = opts.sampleRate || 16000;
  const fps = opts.fps || 30;
  const maxJawDeg = Number.isFinite(opts.maxJawDeg) ? opts.maxJawDeg : 25;
  const noiseFloor = Number.isFinite(opts.noiseFloor) ? opts.noiseFloor : 0.02;
  const saturation = Number.isFinite(opts.saturation) ? opts.saturation : 0.5;
  const smoothing = Number.isFinite(opts.smoothing) ? clamp(opts.smoothing, 0, 0.95) : 0.35;
  if (!(sampleRate > 0) || !(fps > 0) || !(saturation > noiseFloor)) {
    throw new Error('audioEnvelopeToLipSync: opts khong hop le (sampleRate/fps/saturation)');
  }
  const hop = Math.max(1, Math.floor(sampleRate / fps));
  const frameCount = Math.ceil(samples.length / hop);
  const frames = [];
  let env = 0;
  let peak = 0, sum = 0, voiced = 0;
  for (let f = 0; f < frameCount; f++) {
    const start = f * hop;
    const end = Math.min(samples.length, start + hop);
    let sq = 0, zc = 0, prev = 0;
    for (let i = start; i < end; i++) {
      const v = samples[i];
      sq += v * v;
      if (i > start && ((v >= 0) !== (prev >= 0))) zc++;
      prev = v;
    }
    const n = Math.max(1, end - start);
    const rms = Math.sqrt(sq / n);
    env = smoothing * env + (1 - smoothing) * rms;
    const jawOpen = clamp((env - noiseFloor) / (saturation - noiseFloor), 0, 1);
    const zcr = zc / n;
    const lipStretch = clamp((zcr - 0.05) / 0.25, 0, 1);
    const time = +(f / fps).toFixed(4);
    frames.push({ time, rms: +rms.toFixed(4), jawOpen: +jawOpen.toFixed(4), jawDeg: +(jawOpen * maxJawDeg).toFixed(2), lipStretch: +lipStretch.toFixed(3) });
    peak = Math.max(peak, jawOpen);
    sum += jawOpen;
    if (jawOpen > 0.1) voiced++;
  }
  return {
    frames,
    frameCount,
    fps,
    duration: +(samples.length / sampleRate).toFixed(4),
    peakJawOpen: +peak.toFixed(4),
    meanJawOpen: +(sum / Math.max(1, frameCount)).toFixed(4),
    voicedFrames: voiced,
    note: 'Envelope-based (RMS -> ham): khong phan biet phoneme.',
  };
}

// --- Pose to Animation (1484) ---------------------------------------------------------------
// Map khop mocap -> xuong (giong 53.BONE_JOINTS): [originJoint, distalJoint].
const BONE_JOINTS_1484 = Object.freeze({
  hips: ['hips', 'chest'],
  spine: ['hips', 'chest'],
  chest: ['chest', 'neck'],
  neck: ['chest', 'neck'],
  head: ['neck', 'nose'],
  shoulder_L: ['chest', 'shoulder_L'],
  shoulder_R: ['chest', 'shoulder_R'],
  upperArm_L: ['shoulder_L', 'elbow_L'],
  upperArm_R: ['shoulder_R', 'elbow_R'],
  lowerArm_L: ['elbow_L', 'wrist_L'],
  lowerArm_R: ['elbow_R', 'wrist_R'],
  upperLeg_L: ['hip_L', 'knee_L'],
  upperLeg_R: ['hip_R', 'knee_R'],
  lowerLeg_L: ['knee_L', 'ankle_L'],
  lowerLeg_R: ['knee_R', 'ankle_R'],
  foot_L: ['ankle_L', 'footIndex_L'],
  foot_R: ['ankle_R', 'footIndex_R'],
});
function rotationFromUnitVectors(a, b) {
  const v = cross(a, b);
  const c = clamp(dot(a, b), -1, 1);
  if (c > 1 - 1e-9) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  if (c < -1 + 1e-9) {
    const axis = Math.abs(a[0]) < 0.9 ? norm(cross(a, [1, 0, 0])) : norm(cross(a, [0, 1, 0]));
    const [x, y, z] = axis;
    return [
      [2 * x * x - 1, 2 * x * y, 2 * x * z],
      [2 * x * y, 2 * y * y - 1, 2 * y * z],
      [2 * x * z, 2 * y * z, 2 * z * z - 1],
    ];
  }
  const [x, y, z] = v;
  const s = 1 / (1 + c);
  return [
    [1 - s * (y * y + z * z), s * x * y - z, s * x * z + y],
    [s * x * y + z, 1 - s * (x * x + z * z), s * y * z - x],
    [s * x * z - y, s * y * z + x, 1 - s * (x * x + y * y)],
  ];
}
// R = Rx*Ry*Rz -> Euler XYZ (do), giong 53.matToEulerXYZDeg.
function matToEulerXYZDeg(R) {
  const sy = clamp(R[0][2], -1, 1);
  const y = Math.asin(sy);
  let x, z;
  if (Math.abs(Math.cos(y)) > 1e-6) {
    x = Math.atan2(-R[1][2], R[2][2]);
    z = Math.atan2(-R[0][1], R[0][0]);
  } else {
    x = Math.atan2(R[1][0], R[1][1]);
    z = 0;
  }
  return [x * RAD, y * RAD, z * RAD];
}
function tposeDirections69(profile) {
  const byName = new Map((profile.bones ?? []).map((b) => [b.name, b]));
  const childOf = new Map();
  for (const b of profile.bones ?? []) {
    if (b.parent && !childOf.has(b.parent)) childOf.set(b.parent, b);
  }
  const dir = {};
  for (const b of profile.bones ?? []) {
    let v = null;
    if (b.name === 'shoulder_L' || b.name === 'shoulder_R') v = b.pos;
    else if (childOf.has(b.name)) v = childOf.get(b.name).pos;
    else if (b.name === 'head') v = [0, 0, 1];
    else v = b.pos;
    dir[b.name] = norm(v);
  }
  return { dir, byName };
}
/**
 * poseJointsToAnimation(joints, profile, opts) (1484) — pose tinh (khop 3D
 * dang met, dang output cua 53.landmarksToJoints hoac nhap tay) -> clip
 * animation giu pose do. opts: {fps, duration, swayAmpDeg (tho nhe),
 * name}. Sway > 0: nguc xoay +-swayAmpDeg + hong nhap nho theo sin 1 Hz.
 * Tra {clip, jointAnglesDeg, wristTravelM, skippedBones}.
 */
export function poseJointsToAnimation(joints, profile, opts = {}) {
  checkProfile(profile);
  if (!joints || !joints.hips) throw new Error('poseJointsToAnimation: can joints co hips');
  const fps = opts.fps || 30;
  const duration = Number.isFinite(opts.duration) && opts.duration > 0 ? opts.duration : 1;
  const swayAmpDeg = Number.isFinite(opts.swayAmpDeg) ? opts.swayAmpDeg : 0;
  const frameCount = Math.max(2, Math.round(duration * fps) + 1);
  const times = Array.from({ length: frameCount }, (_, i) => +(i / fps).toFixed(4));
  const { dir: tDir, byName } = tposeDirections69(profile);
  const order = [...profile.bones];
  const worldByBone = new Map();
  const baseRots = {};
  const skippedBones = [];
  const jointAnglesDeg = {};
  for (const bone of order) {
    const pair = BONE_JOINTS_1484[bone.name];
    if (!pair) { skippedBones.push({ bone: bone.name, reason: 'khong co map khop pose' }); continue; }
    const [oKey, dKey] = pair;
    const o = joints[oKey], d = joints[dKey];
    if (!o || !d) { skippedBones.push({ bone: bone.name, reason: `thieu khop ${oKey}/${dKey}` }); continue; }
    const obs = norm(sub(d, o));
    if (!Number.isFinite(obs[0] + obs[1] + obs[2])) { skippedBones.push({ bone: bone.name, reason: 'khop khong huu han' }); continue; }
    jointAnglesDeg[bone.name] = +angleBetweenDeg(tDir[bone.name], obs).toFixed(2);
    const w = rotationFromUnitVectors(tDir[bone.name], obs);
    const parent = byName.get(bone.name)?.parent;
    const parentWorld = parent ? worldByBone.get(parent) : null;
    const local = parentWorld ? matMul(matTranspose(parentWorld), w) : w;
    baseRots[bone.name] = matToEulerXYZDeg(local);
    worldByBone.set(bone.name, w);
  }
  if (Object.keys(baseRots).length === 0) {
    throw new Error('poseJointsToAnimation: khong build duoc track nao (thieu khop pose)');
  }
  const tracks = {};
  for (const [bone, rot] of Object.entries(baseRots)) {
    const rotationsDeg = times.map((t, i) => {
      const r = [...rot];
      // Sway: nguc/spine xoay nhe quanh X theo sin 1 Hz.
      if (swayAmpDeg !== 0 && (bone === 'chest' || bone === 'spine')) {
        r[0] = rot[0] + swayAmpDeg * Math.sin(2 * Math.PI * 1.0 * t);
      }
      return r.map((v) => +v.toFixed(4));
    });
    tracks[bone] = { times: [...times], rotationsDeg };
  }
  // Hips positions = vi tri hips (root motion), + bob nhe neu sway.
  if (tracks.hips) {
    tracks.hips.positions = times.map((t) => {
      const p = [...joints.hips];
      if (swayAmpDeg !== 0) p[1] += 0.002 * Math.sin(2 * Math.PI * 1.0 * t);
      return p.map((v) => +v.toFixed(5));
    });
  }
  // wrist travel: khoang di chuyen cua co tay trong clip (0 neu khong sway).
  let wristTravelM = 0;
  if (swayAmpDeg !== 0 && joints.wrist_L && joints.wrist_R) {
    // Uoc luong qua bien do sway: co tay di chuyen ~ amp * chieu dai tay.
    wristTravelM = +(2 * Math.sin(swayAmpDeg * DEG) * 0.58).toFixed(4);
  }
  return {
    clip: {
      name: opts.name || 'PoseAnimation',
      duration: +times[times.length - 1].toFixed(4),
      fps,
      procedural: false,
      poseToAnimation: true,
      source: 'pose-joints',
      tracks,
    },
    jointAnglesDeg,
    wristTravelM,
    skippedBones,
    frameCount,
  };
}

// --- Motion Capture IK Correction (335) — BVH that ----------------------------------
// Don vi file CMU: giu nguyen don vi goc; 1 unit ≈ 0.074 m neu subject cao
// 1,73 m (suy tu chieu cao skeleton do duoc 23,44 unit) — chi dung bao cao mm.
export const BVH_UNIT_NOTE = 'File CMU dung don vi goc (skeleton cao ~23,4 unit); 1 unit ≈ 0.074 m neu subject cao 1,73 m — chi dung de bao cao mm, ti le giam slide khong phu thuoc don vi.';
export const BVH_UNIT_TO_M = 0.074;

/**
 * parseBvh(text) — parse BVH: {joints, rootName, frames, frameCount,
 * frameTime, channelCount}. joints: {name, parent, children, offset,
 * channels, chStart, isEndSite}.
 */
export function parseBvh(text) {
  if (typeof text !== 'string' || !text.includes('HIERARCHY')) {
    throw new Error('parseBvh: text khong phai BVH (thieu HIERARCHY)');
  }
  const lines = text.split(/\r?\n/);
  let i = 0;
  const joints = [];
  let channelCursor = 0;
  const parseBlock = (name, parent) => {
    const joint = { name, parent, children: [], offset: null, channels: [], chStart: -1, isEndSite: false };
    joints.push(joint);
    while (i < lines.length) {
      const line = lines[i++].trim();
      if (line.startsWith('OFFSET')) {
        joint.offset = line.split(/\s+/).slice(1).map(Number);
      } else if (line.startsWith('CHANNELS')) {
        const parts = line.split(/\s+/);
        const n = parseInt(parts[1], 10);
        joint.channels = parts.slice(2, 2 + n);
        joint.chStart = channelCursor;
        channelCursor += n;
      } else if (line.startsWith('JOINT')) {
        const child = parseBlock(line.split(/\s+/)[1], name);
        joint.children.push(child);
      } else if (line.startsWith('End Site')) {
        const end = { name: `${name}_End`, parent: name, children: [], offset: null, channels: [], chStart: -1, isEndSite: true };
        joints.push(end);
        joint.children.push(end);
        // Doc block End Site { OFFSET ... }.
        while (i < lines.length) {
          const l = lines[i++].trim();
          if (l.startsWith('OFFSET')) end.offset = l.split(/\s+/).slice(1).map(Number);
          else if (l === '}') break;
        }
      } else if (line === '}') {
        return joint;
      }
    }
    return joint;
  };
  let root = null;
  while (i < lines.length) {
    const line = lines[i].trim();
    if (line.startsWith('ROOT')) { root = parseBlock(line.split(/\s+/)[1], null); break; }
    i++;
  }
  if (!root) throw new Error('parseBvh: khong tim thay ROOT');
  const mi = lines.findIndex((l) => l.trim() === 'MOTION');
  if (mi < 0) throw new Error('parseBvh: khong tim thay MOTION');
  const frameCount = parseInt(lines[mi + 1].trim().split(/\s+/)[1], 10);
  const frameTime = parseFloat(lines[mi + 2].trim().split(/\s+/)[2]);
  const frames = [];
  for (let f = 0; f < frameCount; f++) {
    const row = lines[mi + 3 + f];
    if (row === undefined) throw new Error(`parseBvh: thieu frame ${f}`);
    const vals = row.trim().split(/\s+/).map(Number);
    if (vals.length !== channelCursor) throw new Error(`parseBvh: frame ${f} co ${vals.length} gia tri, can ${channelCursor}`);
    frames.push(vals);
  }
  return { joints, rootName: root.name, frames, frameCount, frameTime, channelCount: channelCursor };
}
function rotMatAxis(axis, deg) {
  const a = deg * DEG, c = Math.cos(a), s = Math.sin(a);
  if (axis === 'X') return [[1, 0, 0], [0, c, -s], [0, s, c]];
  if (axis === 'Y') return [[c, 0, s], [0, 1, 0], [-s, 0, c]];
  return [[c, -s, 0], [s, c, 0], [0, 0, 1]];
}
/**
 * bvhFkFrame(bvh, frameIndex) — FK 1 frame: {pos, rot} theo ten joint.
 * Thu tu xoay: R = R1*R2*R3 theo thu tu CHANNELS liet ke.
 */
export function bvhFkFrame(bvh, frameIndex) {
  if (!bvh || !Array.isArray(bvh.frames) || frameIndex < 0 || frameIndex >= bvh.frames.length) {
    throw new Error('bvhFkFrame: frameIndex ngoai pham vi');
  }
  const frame = bvh.frames[frameIndex];
  const pos = {}, rot = {};
  const byName = new Map(bvh.joints.map((j) => [j.name, j]));
  const compute = (joint) => {
    if (pos[joint.name]) return;
    const vals = frame.slice(joint.chStart, joint.chStart + joint.channels.length);
    const mats = [];
    let pi = 0;
    for (let k = 0; k < joint.channels.length; k++) {
      const c = joint.channels[k];
      if (c.endsWith('position')) { pi = vals[k]; void pi; continue; }
      if (c.endsWith('rotation')) mats.push(rotMatAxis(c[0], vals[k]));
    }
    let local = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    for (const m of mats) local = matMul(local, m);
    if (!joint.parent) {
      pos[joint.name] = [frame[joint.chStart], frame[joint.chStart + 1], frame[joint.chStart + 2]];
      rot[joint.name] = local;
    } else {
      const parent = byName.get(joint.parent);
      compute(parent);
      rot[joint.name] = matMul(rot[joint.parent], local);
      const off = matVec(rot[joint.parent], joint.offset);
      const pp = pos[joint.parent];
      pos[joint.name] = [pp[0] + off[0], pp[1] + off[1], pp[2] + off[2]];
    }
  };
  for (const j of bvh.joints) compute(j);
  return { pos, rot };
}
/** matToEulerZYX(R) — Euler (deg) cho R = Rz(gamma)*Ry(beta)*Rx(alpha). */
export function matToEulerZYX(R) {
  const beta = Math.asin(clamp(-R[2][0], -1, 1)) * RAD;
  let alpha, gamma;
  if (Math.abs(Math.cos(beta * DEG)) > 1e-6) {
    alpha = Math.atan2(R[2][1], R[2][2]) * RAD;
    gamma = Math.atan2(R[1][0], R[0][0]) * RAD;
  } else {
    alpha = 0;
    gamma = -Math.atan2(R[0][1], R[1][1]) * RAD;
  }
  return { x: alpha, y: beta, z: gamma };
}
function solveTwoBone69(rootPos, targetPos, polePos, lenA, lenB) {
  const toTarget = sub(targetPos, rootPos);
  const dRaw = len(toTarget);
  const maxReach = lenA + lenB;
  const minReach = Math.abs(lenA - lenB);
  let d = dRaw, reachable = true, clamped = false;
  if (dRaw > maxReach) { d = maxReach; reachable = false; clamped = true; }
  else if (dRaw < Math.max(minReach, 1e-9)) { d = Math.max(minReach, 1e-9); reachable = false; clamped = true; }
  const axis = dRaw < 1e-12 ? [0, 0, 1] : norm(toTarget);
  const target = add(rootPos, scaleV(axis, d));
  const poleD = (() => {
    const w = sub(sub(polePos, rootPos), scaleV(axis, dot(sub(polePos, rootPos), axis)));
    if (len(w) < 1e-9) {
      const alt = Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      return norm(sub(alt, scaleV(axis, dot(alt, axis))));
    }
    return norm(w);
  })();
  const cosA = clamp((lenA * lenA + d * d - lenB * lenB) / (2 * lenA * d), -1, 1);
  const angleA = Math.acos(cosA);
  const midPos = add(rootPos, add(scaleV(axis, lenA * Math.cos(angleA)), scaleV(poleD, lenA * Math.sin(angleA))));
  return { midPos, endPos: [...target], target, reachable, clamped };
}
function percentile(sorted, q) {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * q)))];
}
/**
 * measureToeSlide(bvh, opts) — do slide cua toe (LeftToeBase/RightToeBase)
 * trong stance: ground = percentile 5% cua Y toe; stance = Y < ground+0.35.
 * Tra {perFoot, totalPathU, totalDriftU, frameCount} (don vi file).
 */
export function measureToeSlide(bvh, opts = {}) {
  const toeL = opts.toeL || 'LeftToeBase';
  const toeR = opts.toeR || 'RightToeBase';
  const heightTol = Number.isFinite(opts.heightTol) ? opts.heightTol : 0.35;
  const minLen = Number.isFinite(opts.minLen) ? opts.minLen : 5;
  const out = { perFoot: {}, totalPathU: 0, totalDriftU: 0, frameCount: bvh.frameCount };
  for (const toe of [toeL, toeR]) {
    const traj = [];
    for (let f = 0; f < bvh.frameCount; f++) traj.push(bvhFkFrame(bvh, f).pos[toe]);
    const ys = traj.map((p) => p[1]).sort((a, b) => a - b);
    const ground = percentile(ys, 0.05);
    let segs = [], cur = null;
    for (let f = 0; f < traj.length; f++) {
      const low = traj[f][1] < ground + heightTol;
      if (low && !cur) cur = { from: f, to: f };
      else if (low) cur.to = f;
      else if (cur) { segs.push(cur); cur = null; }
    }
    if (cur) segs.push(cur);
    segs = segs.filter((s) => s.to - s.from + 1 >= minLen);
    let totalPath = 0, totalDrift = 0;
    const segInfo = segs.map((s) => {
      let path = 0;
      for (let f = s.from + 1; f <= s.to; f++) {
        path += Math.hypot(traj[f][0] - traj[f - 1][0], traj[f][2] - traj[f - 1][2]);
      }
      const drift = Math.hypot(traj[s.to][0] - traj[s.from][0], traj[s.to][2] - traj[s.from][2]);
      totalPath += path; totalDrift += drift;
      return { from: s.from, to: s.to, frames: s.to - s.from + 1, pathU: +path.toFixed(3), driftU: +drift.toFixed(3) };
    });
    out.perFoot[toe] = { groundY: +ground.toFixed(3), segments: segInfo, totalPathU: +totalPath.toFixed(3), totalDriftU: +totalDrift.toFixed(3) };
    out.totalPathU += totalPath;
    out.totalDriftU += totalDrift;
  }
  out.totalPathU = +out.totalPathU.toFixed(3);
  out.totalDriftU = +out.totalDriftU.toFixed(3);
  return out;
}
/**
 * detectToeContacts(bvh, opts) — stance that de khoa: toe thap (Y <
 * ground+heightTol) VA toc do ngang thap (< speedTol /frame). Merge gap
 * <= 3 frame, bo doan < minLen. Anchor = median XZ cua toe o giua doan.
 */
export function detectToeContacts(bvh, opts = {}) {
  const toeL = opts.toeL || 'LeftToeBase';
  const toeR = opts.toeR || 'RightToeBase';
  const footL = opts.footL || 'LeftFoot';
  const footR = opts.footR || 'RightFoot';
  const heightTol = Number.isFinite(opts.heightTol) ? opts.heightTol : 0.35;
  const speedTol = Number.isFinite(opts.speedTol) ? opts.speedTol : 0.05;
  const minLen = Number.isFinite(opts.minLen) ? opts.minLen : 5;
  const contacts = [];
  for (const [toe, foot] of [[toeL, footL], [toeR, footR]]) {
    const traj = [];
    for (let f = 0; f < bvh.frameCount; f++) traj.push(bvhFkFrame(bvh, f).pos[toe]);
    const ys = traj.map((p) => p[1]).sort((a, b) => a - b);
    const ground = percentile(ys, 0.05);
    let segs = [], cur = null;
    for (let f = 0; f < traj.length; f++) {
      // speed: buoc vao frame f (f=0 dung forward difference — frame glitch
      // teleport se tu loai). Y phai nam trong [ground-0.3, ground+heightTol)
      // de loai frame glitch chim sau duoi mat dat (vd f0 cua 07_01: -0.8).
      const speed = f === 0
        ? (traj.length > 1 ? Math.hypot(traj[1][0] - traj[0][0], traj[1][2] - traj[0][2]) : 0)
        : Math.hypot(traj[f][0] - traj[f - 1][0], traj[f][2] - traj[f - 1][2]);
      const low = traj[f][1] < ground + heightTol && traj[f][1] >= ground - 0.3 && speed < speedTol;
      if (low && !cur) cur = { from: f, to: f };
      else if (low) cur.to = f;
      else if (cur) { segs.push(cur); cur = null; }
    }
    if (cur) segs.push(cur);
    // Merge gap <= 2.
    const merged = [];
    for (const s of segs) {
      const last = merged[merged.length - 1];
      if (last && s.from - last.to <= 3) last.to = s.to;
      else merged.push({ ...s });
    }
    for (const s of merged) {
      if (s.to - s.from + 1 < minLen) continue;
      const midFrom = s.from + Math.floor((s.to - s.from) * 0.25);
      const midTo = s.from + Math.ceil((s.to - s.from) * 0.75);
      const xs = [], zs = [];
      for (let f = midFrom; f <= midTo; f++) { xs.push(traj[f][0]); zs.push(traj[f][2]); }
      xs.sort((a, b) => a - b); zs.sort((a, b) => a - b);
      const anchor = [xs[Math.floor(xs.length / 2)], ground, zs[Math.floor(zs.length / 2)]];
      contacts.push({ foot, toe, from: s.from, to: s.to, frames: s.to - s.from + 1, anchor, groundY: ground });
    }
  }
  contacts.sort((a, b) => a.from - b.from);
  return contacts;
}
function smoothstep(u) { return u * u * (3 - 2 * u); }
function writeJointEuler(frame, joint, Rlocal) {
  // Ghi Rlocal ve cac kenh rotation cua joint theo thu tu CHANNELS.
  // Chi ho tro joint co 3 kenh rotation (Z,Y,X hoac bat ky thu tu nao voi
  // du 3 truc X/Y/Z). Tra false neu khong viet duoc.
  const rotCh = joint.channels.map((c, i) => ({ c, i })).filter((x) => x.c.endsWith('rotation'));
  if (rotCh.length !== 3) return false;
  const axes = rotCh.map((x) => x.c[0]);
  if (!['X', 'Y', 'Z'].every((a) => axes.includes(a))) return false;
  // Tinh Euler theo thu tu kenh: R = R_first * R_second * R_third.
  // Dung cong thuc tong quat: trich goc theo tung truc bang cach giai
  // R theo thu tu da cho (chi ho tro thu tu Z,Y,X va X,Y,Z pho bien).
  const e = matToEulerZYX(Rlocal); // R = Rz*Ry*Rx
  const byAxis = { X: e.x, Y: e.y, Z: e.z };
  // Neu thu tu kenh khong phai Z,Y,X thi Rlocal phai duoc trich theo thu tu
  // do; hien chi ho tro Z,Y,X (chuan CMU) — thu tu khac tra false.
  if (axes.join('') !== 'ZYX') return false;
  for (const { c, i } of rotCh) frame[joint.chStart + i] = byAxis[c[0]];
  return true;
}
/**
 * correctFootSlideBvh(bvh, opts) (335) — khoa toe tai anchor trong stance
 * (blend 3 frame o 2 dau), giai lai chan 2-bone (hip->knee->ankle) va bu
 * xoay ban chan de giu huong ban chan goc. Tra {bvh (moi, frames da sua),
 * report: {contacts, before, after, correctedFrames, maxKneeChangeDeg,
 * unreachableFrames, reductionPct}}.
 * Leg map mac dinh (CMU): L: LHipJoint/LeftUpLeg/LeftLeg/LeftFoot/LeftToeBase;
 * R: RHipJoint/RightUpLeg/RightLeg/RightFoot/RightToeBase.
 */
export function correctFootSlideBvh(bvh, opts = {}) {
  const legs = opts.legs || [
    { hip: 'LHipJoint', thigh: 'LeftUpLeg', knee: 'LeftLeg', foot: 'LeftFoot', toe: 'LeftToeBase' },
    { hip: 'RHipJoint', thigh: 'RightUpLeg', knee: 'RightLeg', foot: 'RightFoot', toe: 'RightToeBase' },
  ];
  const blendFrames = Number.isFinite(opts.blendFrames) ? opts.blendFrames : 3;
  const before = measureToeSlide(bvh, opts);
  const contacts = detectToeContacts(bvh, opts);
  const byName = new Map(bvh.joints.map((j) => [j.name, j]));
  const newFrames = bvh.frames.map((row) => [...row]);
  const corrected = { ...bvh, frames: newFrames };
  let correctedFrames = 0;
  let maxKneeChangeDeg = 0;
  let unreachableFrames = 0;
  // Map frame -> {leg, toeTarget, weight}.
  const plan = new Map();
  for (const c of contacts) {
    for (let f = Math.max(0, c.from - blendFrames); f <= Math.min(bvh.frameCount - 1, c.to + blendFrames); f++) {
      let w = 1;
      if (f < c.from) w = smoothstep((f - (c.from - blendFrames) + 1) / (blendFrames + 1));
      else if (f > c.to) w = 1 - smoothstep((f - c.to) / (blendFrames + 1));
      if (!plan.has(f)) plan.set(f, []);
      plan.get(f).push({ contact: c, weight: w });
    }
  }
  for (const [f, items] of [...plan.entries()].sort((a, b) => a[0] - b[0])) {
    for (const { contact, weight } of items) {
      if (weight <= 0) continue;
      const leg = legs.find((l) => l.toe === contact.toe);
      if (!leg) continue;
      const joints = [leg.hip, leg.thigh, leg.knee, leg.foot, leg.toe].map((n) => byName.get(n));
      if (joints.some((j) => !j)) continue;
      const fk = bvhFkFrame(bvh, f);
      const toeOrig = fk.pos[leg.toe];
      const toeTarget = [
        lerp(toeOrig[0], contact.anchor[0], weight),
        lerp(toeOrig[1], contact.anchor[1], weight),
        lerp(toeOrig[2], contact.anchor[2], weight),
      ];
      // Ankle target = toeTarget - R_foot_world * toeOffset (giu huong chan).
      const toeOffset = joints[4].offset;
      const rFootWorld = fk.rot[leg.foot];
      const ankleTarget = sub(toeTarget, matVec(rFootWorld, toeOffset));
      const hipPos = fk.pos[leg.thigh];
      const kneePosOrig = fk.pos[leg.knee];
      const anklePosOrig = fk.pos[leg.foot];
      const lenA = dist(kneePosOrig, hipPos);
      const lenB = dist(anklePosOrig, kneePosOrig);
      const solved = solveTwoBone69(hipPos, ankleTarget, kneePosOrig, lenA, lenB);
      if (!solved.reachable) unreachableFrames++;
      // Goc khop goi truoc/sau (do).
      const kneeBefore = angleBetweenDeg(sub(hipPos, kneePosOrig), sub(anklePosOrig, kneePosOrig));
      const kneeAfter = angleBetweenDeg(sub(hipPos, solved.midPos), sub(solved.endPos, solved.midPos));
      maxKneeChangeDeg = Math.max(maxKneeChangeDeg, Math.abs(kneeAfter - kneeBefore));
      // Suy ra rotation moi cho thigh/knee/foot (local), ghi vao frame.
      const rParentThigh = fk.rot[leg.hip];
      const restDirAWorld = matVec(rParentThigh, norm(joints[2].offset));
      const dirA = norm(sub(solved.midPos, hipPos));
      const dirB = norm(sub(solved.endPos, solved.midPos));
      const rThighWorld = matMul(alignMat(restDirAWorld, dirA), rParentThigh);
      const rThighLocal = matMul(matTranspose(rParentThigh), rThighWorld);
      const restDirBWorld = matVec(rThighWorld, norm(joints[3].offset));
      const rKneeWorld = matMul(alignMat(restDirBWorld, dirB), rThighWorld);
      const rKneeLocal = matMul(matTranspose(rThighWorld), rKneeWorld);
      // Foot: giu world rotation goc.
      const rFootLocal = matMul(matTranspose(rKneeWorld), rFootWorld);
      const frame = newFrames[f];
      const ok1 = writeJointEuler(frame, joints[1], rThighLocal);
      const ok2 = writeJointEuler(frame, joints[2], rKneeLocal);
      const ok3 = writeJointEuler(frame, joints[3], rFootLocal);
      if (ok1 && ok2 && ok3) correctedFrames++;
    }
  }
  const after = measureToeSlide(corrected, opts);
  const reductionPct = before.totalPathU > 0 ? +((1 - after.totalPathU / before.totalPathU) * 100).toFixed(1) : 0;
  // Slide chi trong cac contact (khong tinh swing/transition ngoai contact).
  const contactSlide = (bvhData) => {
    let path = 0, drift = 0;
    for (const c of contacts) {
      let prev = null, start = null, end = null;
      for (let f = c.from; f <= c.to; f++) {
        const p = bvhFkFrame(bvhData, f).pos[c.toe];
        if (!start) start = p;
        end = p;
        if (prev) path += Math.hypot(p[0] - prev[0], p[2] - prev[2]);
        prev = p;
      }
      if (start && end) drift += Math.hypot(end[0] - start[0], end[2] - start[2]);
    }
    return { pathU: +path.toFixed(3), driftU: +drift.toFixed(3) };
  };
  const contactBefore = contactSlide(bvh);
  const contactAfter = contactSlide(corrected);
  const contactReductionPct = contactBefore.pathU > 0
    ? +((1 - contactAfter.pathU / contactBefore.pathU) * 100).toFixed(1) : 0;
  return {
    bvh: corrected,
    report: {
      contacts: contacts.map((c) => ({ foot: c.foot, from: c.from, to: c.to, frames: c.frames, anchor: c.anchor.map((v) => +v.toFixed(3)) })),
      contactCount: contacts.length,
      before: { totalPathU: before.totalPathU, totalDriftU: before.totalDriftU },
      after: { totalPathU: after.totalPathU, totalDriftU: after.totalDriftU },
      reductionPct,
      contactSlideBefore: contactBefore,
      contactSlideAfter: contactAfter,
      contactReductionPct,
      correctedFrames,
      maxKneeChangeDeg: +maxKneeChangeDeg.toFixed(2),
      unreachableFrames,
      unitNote: BVH_UNIT_NOTE,
    },
  };
}
/**
 * serializeBvh(bvh) — ghi lai BVH text (HIERARCHY + MOTION) tu cau truc
 * da parse (dung de xuat file sau khi sua). So thap phan: 4 chu so.
 */
export function serializeBvh(bvh) {
  const fmt = (v) => {
    const s = Number(v).toFixed(4);
    return s === '-0.0000' ? '0.0000' : s;
  };
  const lines = ['HIERARCHY'];
  const byName = new Map(bvh.joints.map((j) => [j.name, j]));
  const writeJoint = (joint, depth, isRoot) => {
    const pad = '\t'.repeat(depth);
    lines.push(`${pad}${isRoot ? 'ROOT' : 'JOINT'} ${joint.name}`);
    lines.push(`${pad}{`);
    lines.push(`${pad}\tOFFSET ${joint.offset.map(fmt).join(' ')}`);
    if (joint.channels.length > 0) {
      lines.push(`${pad}\tCHANNELS ${joint.channels.length} ${joint.channels.join(' ')}`);
    }
    for (const child of joint.children) {
      if (child.isEndSite) {
        lines.push(`${pad}\tEnd Site`);
        lines.push(`${pad}\t{`);
        lines.push(`${pad}\t\tOFFSET ${child.offset.map(fmt).join(' ')}`);
        lines.push(`${pad}\t}`);
      } else {
        writeJoint(child, depth + 1, false);
      }
    }
    lines.push(`${pad}}`);
  };
  writeJoint(byName.get(bvh.rootName), 0, true);
  lines.push('MOTION');
  lines.push(`Frames: ${bvh.frameCount}`);
  lines.push(`Frame Time: ${bvh.frameTime}`);
  for (const row of bvh.frames) lines.push(row.map(fmt).join(' '));
  return lines.join('\n') + '\n';
}

// --- UI panel ------------------------------------------------------------------
/**
 * registerMeshTopology23Panel(root, ctx) — panel mesh/topology/skin (RIGA 2.3).
 * root: element DOM (hoac document); ctx: {document?, profile, mesh,
 *   selection, groups, collections, onResult?}. Chi tao DOM khi duoc goi;
 *   tra null khi khong co document (node). Khong tu gan vao Rigapro.html.
 */
export function registerMeshTopology23Panel(root, ctx = {}) {
  const doc = ctx.document || (typeof document !== 'undefined' ? document : null);
  if (!doc || !root || typeof doc.createElement !== 'function') return null;
  const mount = root === doc ? doc.body : root;
  if (!mount || typeof mount.appendChild !== 'function') return null;
  const el = doc.createElement('div');
  el.setAttribute('data-panel', 'mesh-topology-23');
  const title = doc.createElement('h3');
  title.textContent = 'Mesh / Topology / Skin — RIGA 2.3 (28/44/45/51/73/74/75/76/135/177–180/653)';
  el.appendChild(title);
  const out = doc.createElement('pre');
  out.setAttribute('data-out', 'mesh-topology-23');
  out.textContent = 'Chua chay tac vu nao.';
  const show = (label, obj) => {
    out.textContent = `${label}\n${JSON.stringify(obj, null, 2)}`;
    if (typeof ctx.onResult === 'function') ctx.onResult(label, obj);
  };
  const mkBtn = (label, fn) => {
    const b = doc.createElement('button');
    b.textContent = label;
    b.addEventListener('click', () => {
      try {
        show(label, fn());
      } catch (e) {
        show(label, { ok: false, error: e?.message || String(e) });
      }
    });
    el.appendChild(b);
    return b;
  };
  mkBtn('Phan loai rig', () => {
    if (!ctx.profile) throw new Error('Panel can ctx.profile');
    return classifyRig(ctx.profile);
  });
  mkBtn('Phan tich topology mesh', () => {
    if (!ctx.mesh) throw new Error('Panel can ctx.mesh {positions, indices}');
    return analyzeTopology(ctx.mesh);
  });
  mkBtn('Doi xung mesh', () => {
    if (!ctx.mesh) throw new Error('Panel can ctx.mesh {positions, indices}');
    return detectSymmetry(ctx.mesh);
  });
  mkBtn('Auto skin bind', () => {
    if (!ctx.profile || !ctx.mesh) throw new Error('Panel can ctx.profile + ctx.mesh');
    const bound = autoSkinBind(ctx.mesh, ctx.profile);
    return { bound: bound.bound, vertexCount: bound.vertexCount, unassigned: bound.unassigned, maxInfluencesUsed: bound.maxInfluencesUsed };
  });
  mkBtn('Cay deform bone', () => {
    if (!ctx.profile) throw new Error('Panel can ctx.profile');
    const t = buildDeformBoneTree(ctx.profile);
    return { deformCount: t.deformCount, controlCount: t.controlCount };
  });
  mkBtn('So sanh 2 rig', () => {
    if (!ctx.profile || !ctx.profileB) throw new Error('Panel can ctx.profile + ctx.profileB');
    return compareRigs(ctx.profile, ctx.profileB);
  });
  el.appendChild(out);
  mount.appendChild(el);
  return {
    element: el,
    update(nextCtx = {}) { Object.assign(ctx, nextCtx); },
  };
}
