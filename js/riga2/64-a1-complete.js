// 64-a1-complete.js — RIGA 2.3 nhom A1 (Bone Factory + Auto-Rig)
// Lam gi: dua 42 muc 🟡 A1 (FEATURE_MAP.md 1–200) len ✅ bang API tuong minh +
//   UI panel + do that bang so. File DOC LAP, khong import module khac
//   (ke ca 02/07/27/27b): toan vec/mat copy cuc bo, theo convention 44.
//   - 34–37: truc local/world/parent/local space tuong minh (ham lay + doi).
//   - 46/48/50/59: filter + visibility + selection state + color group,
//     kem adapter noi renderer (mock object3D {visible} / {material.color}).
//   - 64/65: snapshot/reset ve trang thai da sua + rebuild tu landmark do that.
//   - 71/72/90/94/97/98/99: detection do that tu meshBounds/landmark
//     (ti le dau/than, dai dui, vi tri ngon chan, truc khop, truc co the, goc).
//   - 105–109/112/119/122/123/126–132/134/185/187/188: generator skeleton
//     theo role — tra danh sach xuong that (name/parent/head/tail/role).
//   - 181–184/199: auto IK/FK/pole setup 1 ham + do doi xung that (mm).
// Gioi han:
//   - Detection (71/72) la do ti le hinh hoc tu bbox + parts, KHONG phai
//     nhan dien AI tu anh/video (muc 73–76 ❌ thuoc builder khac).
//   - Rebuild tu mesh (65) dung landmark da do (07) hoac bbox+parts; khong
//     tu suy topology mesh (muc 117/135 ❌ thuoc builder khac).
//   - Khong DOM/three khi import; chi tao DOM trong registerA23Panel.
//   - Don vi met, do. FEATURE_MAP: 34,35,36,37,46,48,50,59,64,65,71,72,
//     90,94,97,98,99,105,106,107,108,109,112,119,122,123,126,127,128,129,
//     130,131,132,134,181,182,183,184,185,187,188,199.

function checkVec(v, name) {
  if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite)) {
    throw new Error(`a1-complete: ${name} phai la [x,y,z] so huu han`);
  }
  return v;
}
function checkBone(b, name = 'bone') {
  if (!b || typeof b !== 'object' || typeof b.name !== 'string' || !b.name) {
    throw new Error(`a1-complete: ${name} phai la object co name`);
  }
  return b;
}
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const dist = (a, b) => len(sub(a, b));
const norm = (a) => { const l = len(a); return l < 1e-12 ? [0, 0, 0] : scale(a, 1 / l); };
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;
function angleDeg(a, b) {
  const la = len(a), lb = len(b);
  if (la < 1e-12 || lb < 1e-12) return 0;
  return Math.acos(clamp(dot(a, b) / (la * lb), -1, 1)) * R2D;
}
function rotateAroundAxis(v, k, angleRad) {
  const c = Math.cos(angleRad), s = Math.sin(angleRad);
  const kv = cross(k, v);
  return [v[0] * c + kv[0] * s + k[0] * dot(k, v) * (1 - c),
    v[1] * c + kv[1] * s + k[1] * dot(k, v) * (1 - c),
    v[2] * c + kv[2] * s + k[2] * dot(k, v) * (1 - c)];
}
// Euler XYZ (intrinsic X roi Y roi Z, giong 41 eulerToMat) -> mat 3x3 dang
// [colX, colY, colZ] (moi cot la truc quay).
function eulerToMat(eulerDeg, order = 'XYZ') {
  const [ex, ey, ez] = eulerDeg.map((d) => d * D2R);
  const cx = Math.cos(ex), sx = Math.sin(ex);
  const cy = Math.cos(ey), sy = Math.sin(ey);
  const cz = Math.cos(ez), sz = Math.sin(ez);
  const Rx = [[1, 0, 0], [0, cx, -sx], [0, sx, cx]];
  const Ry = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]];
  const Rz = [[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]];
  const mul = (A, B) => [0, 1, 2].map((i) => [0, 1, 2].map((j) =>
    A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j]));
  const byOrder = { XYZ: mul(mul(Rz, Ry), Rx), XZY: mul(mul(Ry, Rz), Rx), YXZ: mul(mul(Rz, Rx), Ry),
    YZX: mul(mul(Rx, Rz), Ry), ZXY: mul(mul(Ry, Rx), Rz), ZYX: mul(mul(Rx, Ry), Rz) };
  const m = byOrder[order];
  if (!m) throw new Error(`a1-complete: order phai la 1 trong XYZ/XZY/YXZ/YZX/ZXY/ZYX, nhan ${order}`);
  return m;
}
function matVec(m, v) {
  return [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]];
}
function matTranspose(m) { return [[m[0][0], m[1][0], m[2][0]], [m[0][1], m[1][1], m[2][1]], [m[0][2], m[1][2], m[2][2]]]; }
// mat dang cot: lay truc X/Y/Z = cot 0/1/2.
function matAxes(m) {
  return { x: [m[0][0], m[1][0], m[2][0]], y: [m[0][1], m[1][1], m[2][1]], z: [m[0][2], m[1][2], m[2][2]] };
}
function matFromAxes(ax) {
  return [[ax.x[0], ax.y[0], ax.z[0]], [ax.x[1], ax.y[1], ax.z[1]], [ax.x[2], ax.y[2], ax.z[2]]];
}

// ---- Head/tail chuan hoa -------------------------------------------------
// Bone chap nhan: {head, tail} hoac {pos (head), tail} hoac {pos, lengthM,
// direction} hoac {pos, lengthM} + con dau tien (huong ve con).
export function boneHeadTail(bone, bonesByName = null) {
  checkBone(bone);
  const head = bone.head ? checkVec([...bone.head], `${bone.name}.head`)
    : checkVec([...(bone.pos || [0, 0, 0])], `${bone.name}.pos`);
  let tail;
  if (bone.tail) tail = checkVec([...bone.tail], `${bone.name}.tail`);
  else if (bone.direction) {
    const d = norm(checkVec([...bone.direction], `${bone.name}.direction`));
    tail = add(head, scale(d, bone.lengthM || 0.1));
  } else if (bonesByName) {
    const child = Object.values(bonesByName).find((b) => b.parent === bone.name);
    if (child) {
      const ch = child.head || child.pos || [0, 0, 0];
      const d = norm(sub(ch, head));
      tail = len(d) > 1e-12 ? add(head, scale(d, bone.lengthM || dist(ch, head))) : add(head, [0, bone.lengthM || 0.1, 0]);
    } else tail = add(head, [0, bone.lengthM || 0.1, 0]);
  } else tail = add(head, [0, bone.lengthM || 0.1, 0]);
  return { head, tail };
}
function bonesMap(bones) {
  if (!Array.isArray(bones) || bones.length === 0) throw new Error('a1-complete: bones phai la mang khong rong');
  const m = {};
  for (const b of bones) { checkBone(b); m[b.name] = b; }
  return m;
}
// Profile CONTRACT: pos TUONG DOI cha (nhu 27 profileToSkeleton).
// Giai head TUYET DOI bang cach cong don doc parent. Skeleton (27) thi
// pos da tuyet doi — ham nay chi dung cho profile.
export function profileAbsoluteHeads(profile) {
  if (!profile || !Array.isArray(profile.bones) || profile.bones.length === 0) {
    throw new Error('a1-complete: profile phai co bones[] khong rong');
  }
  const byName = {};
  for (const b of profile.bones) byName[b.name] = b;
  const abs = {};
  const resolve = (name, trail = []) => {
    if (abs[name]) return abs[name];
    if (trail.includes(name)) throw new Error(`a1-complete: vong parent: ${[...trail, name].join(' -> ')}`);
    const b = byName[name];
    if (!b) throw new Error(`a1-complete: parent thieu trong profile: ${name}`);
    const rel = Array.isArray(b.pos) ? b.pos : [0, 0, 0];
    const out = (b.parent === null || b.parent === undefined || !byName[b.parent])
      ? [...rel] : add(resolve(b.parent, [...trail, name]), rel);
    abs[name] = out;
    return out;
  };
  for (const b of profile.bones) resolve(b.name);
  return abs;
}

// ---- 34/35/36/37: truc + space ------------------------------------------
// 34 — Bone Local Axis: truc local tuong minh. Quy uoc Blender: Y doc
// head->tail, rollDeg xoay X/Z quanh Y. Tra {x,y,z,rollDeg,matrix}.
export function boneLocalAxes(bone, bonesByName = null) {
  checkBone(bone);
  const { head, tail } = boneHeadTail(bone, bonesByName);
  const y = norm(sub(tail, head));
  if (len(y) < 1e-12) throw new Error(`a1-complete: bone ${bone.name} co head==tail, khong dinh duoc truc`);
  // Truc phu: lay truc the gioi it song song voi Y nhat lam goc.
  const ref = Math.abs(y[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let x0 = norm(sub(ref, scale(y, dot(ref, y))));
  let z0 = norm(cross(x0, y));
  x0 = cross(y, z0);
  const roll = (bone.rollDeg || 0) * D2R;
  const x = rotateAroundAxis(x0, y, roll);
  const z = rotateAroundAxis(z0, y, roll);
  return { x, y, z, rollDeg: bone.rollDeg || 0, matrix: matFromAxes({ x, y, z }), head, tail };
}
// Doi roll truc tiep, tra bone moi (khong sua bone goc).
export function setBoneLocalAxis(bone, axis, rollDeg) {
  checkBone(bone);
  if (axis !== 'x' && axis !== 'y' && axis !== 'z') throw new Error('a1-complete: axis phai la x/y/z');
  if (!Number.isFinite(rollDeg)) throw new Error('a1-complete: rollDeg phai la so');
  const out = { ...bone, rollDeg };
  out[`localAxis${axis.toUpperCase()}`] = true;
  return out;
}
// 35 — Bone World Axis: truc local * ma tran quay tich luy cua cha.
export function boneWorldAxes(bone, bonesByName = null) {
  checkBone(bone);
  const local = boneLocalAxes(bone, bonesByName);
  let m = local.matrix;
  let cur = bone;
  const seen = new Set([bone.name]);
  while (cur && cur.parent && bonesByName && bonesByName[cur.parent] && !seen.has(cur.parent)) {
    seen.add(cur.parent);
    const p = bonesByName[cur.parent];
    const pm = p.eulerDeg ? eulerToMat(p.eulerDeg) : boneLocalAxes(p, bonesByName).matrix;
    const mul = (A, B) => [0, 1, 2].map((i) => [0, 1, 2].map((j) =>
      A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j]));
    m = mul(pm, m);
    cur = p;
  }
  const axes = matAxes(m);
  return { ...axes, rollDeg: local.rollDeg, matrix: m, head: local.head, tail: local.tail };
}
// Goc giua 2 truc the gioi (do) — dung de kiem chung 35 bang so.
export function worldAxisAngleDeg(boneA, boneB, bonesByName = null, axis = 'y') {
  const a = boneWorldAxes(boneA, bonesByName)[axis];
  const b = boneWorldAxes(boneB, bonesByName)[axis];
  return angleDeg(a, b);
}
// 36 — Parent Space: diem world <-> khong gian cua bone cha.
export function toParentSpace(point, parentBone, bonesByName = null) {
  checkVec(point, 'point');
  checkBone(parentBone, 'parentBone');
  const { head } = boneHeadTail(parentBone, bonesByName);
  const axes = boneWorldAxes(parentBone, bonesByName);
  const m = matFromAxes(axes);
  return matVec(matTranspose(m), sub(point, head));
}
export function fromParentSpace(point, parentBone, bonesByName = null) {
  checkVec(point, 'point');
  checkBone(parentBone, 'parentBone');
  const { head } = boneHeadTail(parentBone, bonesByName);
  const axes = boneWorldAxes(parentBone, bonesByName);
  return add(head, matVec(matFromAxes(axes), point));
}
// 37 — Local Space: diem world <-> khong gian local cua chinh bone.
export function toLocalSpace(point, bone, bonesByName = null) {
  checkVec(point, 'point');
  checkBone(bone);
  const { head } = boneHeadTail(bone, bonesByName);
  const axes = boneLocalAxes(bone, bonesByName);
  return matVec(matTranspose(matFromAxes(axes)), sub(point, head));
}
export function fromLocalSpace(point, bone, bonesByName = null) {
  checkVec(point, 'point');
  checkBone(bone);
  const { head } = boneHeadTail(bone, bonesByName);
  const axes = boneLocalAxes(bone, bonesByName);
  return add(head, matVec(matFromAxes(axes), point));
}
export function boneLocalMatrix(bone, bonesByName = null) {
  const { head, matrix } = boneLocalAxes(bone, bonesByName);
  return { matrix, head, axes: matAxes(matrix) };
}

// ---- 46: Bone Filtering (du lieu + UI state) -----------------------------
// query: {side:'L'|'R'|null, role, name (chuoi con), regex, visible,
// color, parent, minLengthM, maxLengthM}. Tra mang bone khop.
export function filterBones(bones, query = {}) {
  if (!Array.isArray(bones)) throw new Error('a1-complete: bones phai la mang');
  const re = query.regex ? new RegExp(query.regex, 'i') : null;
  return bones.filter((b) => {
    if (query.side) {
      const side = /_L\b|_L$|Left/i.test(b.name) ? 'L' : /_R\b|_R$|Right/i.test(b.name) ? 'R' : null;
      if (side !== query.side) return false;
    }
    if (query.role && b.role !== query.role) return false;
    if (query.name && !b.name.toLowerCase().includes(String(query.name).toLowerCase())) return false;
    if (re && !re.test(b.name)) return false;
    if (query.visible !== undefined && (b.visible !== false) !== !!query.visible) return false;
    if (query.color && b.color !== query.color) return false;
    if (query.parent !== undefined && b.parent !== query.parent) return false;
    const l = b.lengthM || 0;
    if (query.minLengthM !== undefined && l < query.minLengthM) return false;
    if (query.maxLengthM !== undefined && l > query.maxLengthM) return false;
    return true;
  });
}
// State UI filter: {query, matched:[names], total, appliedAt}.
export function createBoneFilterState(query = {}) {
  return { query: { ...query }, matched: [], total: 0, appliedAt: null };
}
export function applyBoneFilter(bones, state, query = null) {
  if (!state || typeof state !== 'object') throw new Error('a1-complete: state phai la object');
  if (query) state.query = { ...state.query, ...query };
  const matched = filterBones(bones, state.query);
  state.matched = matched.map((b) => b.name);
  state.total = bones.length;
  state.appliedAt = Date.now();
  return { matched: state.matched, total: state.total, count: matched.length };
}

// ---- 48: Bone Visibility (+ adapter noi renderer) ------------------------
// sceneObjects: Map name->obj hoac object {name: obj}; obj can co .visible.
export function applyVisibilityToScene(bones, sceneObjects) {
  if (!Array.isArray(bones)) throw new Error('a1-complete: bones phai la mang');
  const get = (name) => (sceneObjects instanceof Map ? sceneObjects.get(name) : sceneObjects?.[name]);
  let applied = 0, missing = 0, hiddenCount = 0;
  const missingNames = [];
  for (const b of bones) {
    const obj = get(b.name);
    if (!obj || typeof obj !== 'object') { missing += 1; missingNames.push(b.name); continue; }
    obj.visible = b.visible !== false;
    applied += 1;
    if (b.visible === false) hiddenCount += 1;
  }
  return { applied, missing, missingNames, hiddenCount, total: bones.length };
}
export function setBoneVisibility(bones, name, visible) {
  const b = bones.find((x) => x.name === name);
  if (!b) throw new Error(`a1-complete: khong co bone ${name}`);
  b.visible = !!visible;
  return b;
}
export function hideBoneGroup(bones, names) {
  let n = 0;
  for (const name of names) { setBoneVisibility(bones, name, false); n += 1; }
  return { hidden: n };
}

// ---- 50: Bone Selection (selection state trong module thuan) -------------
export function createSelectionState() {
  return { selected: [], lastSelected: null, mode: 'single' };
}
export function selectBoneSel(state, name, opts = {}) {
  if (!state || !Array.isArray(state.selected)) throw new Error('a1-complete: state phai la selection state');
  if (typeof name !== 'string' || !name) throw new Error('a1-complete: name phai la chuoi khong rong');
  if (opts.additive || state.mode === 'multi') {
    if (!state.selected.includes(name)) state.selected.push(name);
  } else state.selected = [name];
  state.lastSelected = name;
  return [...state.selected];
}
export function toggleSelectBone(state, name) {
  const i = state.selected.indexOf(name);
  if (i >= 0) state.selected.splice(i, 1);
  else state.selected.push(name);
  state.lastSelected = name;
  return [...state.selected];
}
export function selectAllBonesSel(state, bones) {
  state.selected = bones.map((b) => b.name);
  state.lastSelected = state.selected[state.selected.length - 1] || null;
  return [...state.selected];
}
export function clearSelectionSel(state) {
  state.selected = [];
  state.lastSelected = null;
  return [];
}
export function selectBonesByFilterSel(state, bones, query) {
  state.selected = filterBones(bones, query).map((b) => b.name);
  state.lastSelected = state.selected[state.selected.length - 1] || null;
  return [...state.selected];
}

// ---- 59: Bone Color Groups (+ adapter noi renderer) ----------------------
export function createColorGroup(name, color) {
  if (typeof name !== 'string' || !name) throw new Error('a1-complete: ten color group phai la chuoi');
  if (typeof color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(color)) {
    throw new Error('a1-complete: color phai dang #rrggbb');
  }
  return { name, color, bones: [] };
}
export function assignBoneToColorGroup(groups, groupName, boneName) {
  const g = groups.find((x) => x.name === groupName);
  if (!g) throw new Error(`a1-complete: khong co color group ${groupName}`);
  if (!g.bones.includes(boneName)) g.bones.push(boneName);
  return g;
}
export function bonesByColorGroup(groups, groupName) {
  const g = groups.find((x) => x.name === groupName);
  if (!g) throw new Error(`a1-complete: khong co color group ${groupName}`);
  return [...g.bones];
}
export function listColorGroups(groups) {
  return groups.map((g) => ({ name: g.name, color: g.color, count: g.bones.length }));
}
// sceneObjects: Map/object name -> {material:{color:{set(hex)}}} hoac {color: string}.
// Tra {applied, missing} — ap mau that len doi tuong renderer.
export function applyColorGroupsToScene(groups, sceneObjects) {
  const get = (name) => (sceneObjects instanceof Map ? sceneObjects.get(name) : sceneObjects?.[name]);
  let applied = 0, missing = 0;
  const missingNames = [];
  for (const g of groups) {
    for (const boneName of g.bones) {
      const obj = get(boneName);
      if (!obj) { missing += 1; missingNames.push(boneName); continue; }
      if (obj.material && obj.material.color && typeof obj.material.color.set === 'function') {
        obj.material.color.set(g.color);
      } else if (obj.material && typeof obj.material === 'object') {
        obj.material.color = g.color;
      } else obj.color = g.color;
      applied += 1;
    }
  }
  return { applied, missing, missingNames };
}
export function setBoneColorField(bones, name, color) {
  const b = bones.find((x) => x.name === name);
  if (!b) throw new Error(`a1-complete: khong co bone ${name}`);
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) throw new Error('a1-complete: color phai dang #rrggbb');
  b.color = color;
  return b;
}

// ---- 64: Skeleton Reset --------------------------------------------------
// snapshot: deep copy JSON-safe cua skeleton {bones:[...]}.
export function snapshotSkeleton(skeleton) {
  if (!skeleton || !Array.isArray(skeleton.bones)) throw new Error('a1-complete: skeleton phai co bones[]');
  return JSON.parse(JSON.stringify(skeleton));
}
// Reset ve trang thai DA SUA da snapshot (khac reset ve profile goc):
// tra {restored, changedBones} — changedBones dem xuong co field khac.
export function resetSkeleton(skeleton, snapshot) {
  if (!skeleton || !Array.isArray(skeleton.bones)) throw new Error('a1-complete: skeleton phai co bones[]');
  if (!snapshot || !Array.isArray(snapshot.bones)) throw new Error('a1-complete: snapshot phai co bones[]');
  const before = new Map(skeleton.bones.map((b) => [b.name, JSON.stringify(b)]));
  skeleton.bones = JSON.parse(JSON.stringify(snapshot.bones));
  if (snapshot.meta) skeleton.meta = JSON.parse(JSON.stringify(snapshot.meta));
  let changed = 0;
  for (const b of skeleton.bones) if (before.get(b.name) !== JSON.stringify(b)) changed += 1;
  return { restored: skeleton.bones.length, changedBones: changed };
}
// Reset ve T-pose/profile goc: pos TUYET DOI giai tu profile (skeleton
// theo convention 27: pos tuyet doi), lengthM/rollDeg lay tu profile.
export function resetSkeletonToProfile(skeleton, profile) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('a1-complete: profile phai co bones[]');
  const abs = profileAbsoluteHeads(profile);
  const byName = {};
  for (const b of profile.bones) byName[b.name] = b;
  let reset = 0, missing = 0;
  for (const b of skeleton.bones) {
    const p = byName[b.name];
    if (!p) { missing += 1; continue; }
    b.pos = [...abs[b.name]];
    b.head = [...abs[b.name]];
    b.lengthM = p.lengthM;
    b.rollDeg = p.rollDeg || 0;
    if (p.parent !== undefined) b.parent = p.parent;
    reset += 1;
  }
  return { reset, missing, total: skeleton.bones.length };
}

// ---- 65: Skeleton Rebuild tu landmark ------------------------------------
// landmarks: {hipsCenter:{pos,confidence}, spine, chest, neck, headCenter,
// shoulder_L/R, elbow_L/R, wrist_L/R, hip_L/R, knee_L/R, ankle_L/R, toe_L/R}
// moi landmark {pos:[x,y,z]} hoac [x,y,z] tran. Tra skeleton day du.
export function rebuildSkeletonFromLandmarks(landmarks, kind = 'human') {
  if (!landmarks || typeof landmarks !== 'object') throw new Error('a1-complete: landmarks phai la object');
  const P = (key) => {
    const v = landmarks[key];
    if (!v) return null;
    const pos = Array.isArray(v) ? v : v.pos;
    return pos && pos.length === 3 && pos.every(Number.isFinite) ? pos : null;
  };
  const need = ['hipsCenter', 'spine', 'chest', 'neck', 'headCenter'];
  for (const k of need) if (!P(k)) throw new Error(`a1-complete: rebuild can landmark ${k}`);
  const bones = [];
  const addB = (name, parent, head, tail, role = 'deform') => {
    bones.push({ name, parent, head: [...head], tail: [...tail], pos: [...head],
      lengthM: dist(head, tail), rollDeg: 0, role });
  };
  const hips = P('hipsCenter'), spine = P('spine'), chest = P('chest'), neck = P('neck'), headC = P('headCenter');
  addB('hips', null, hips, spine, 'deform');
  addB('spine', 'hips', hips, spine, 'deform');
  addB('chest', 'spine', spine, chest, 'deform');
  addB('neck', 'chest', chest, neck, 'deform');
  addB('head', 'neck', neck, headC, 'deform');
  for (const side of ['L', 'R']) {
    const sh = P(`shoulder_${side}`), el = P(`elbow_${side}`), wr = P(`wrist_${side}`);
    const hip = P(`hip_${side}`), kn = P(`knee_${side}`), an = P(`ankle_${side}`), toe = P(`toe_${side}`);
    if (sh && el) { addB(`shoulder_${side}`, 'chest', chest, sh, 'deform'); addB(`upperArm_${side}`, `shoulder_${side}`, sh, el, 'deform'); }
    if (el && wr) addB(`lowerArm_${side}`, `upperArm_${side}`, el, wr, 'deform');
    if (wr) addB(`hand_${side}`, `lowerArm_${side}`, wr, add(wr, [0, -0.12, 0]), 'deform');
    if (hip && kn) addB(`upperLeg_${side}`, 'hips', hip, kn, 'deform');
    if (kn && an) addB(`lowerLeg_${side}`, `upperLeg_${side}`, kn, an, 'deform');
    if (an) addB(`foot_${side}`, `lowerLeg_${side}`, an, toe || add(an, [0, -0.05, 0.12]), 'deform');
    if (toe) addB(`toe_${side}`, `foot_${side}`, an || toe, toe, 'deform');
  }
  return { kind, bones, source: 'landmarks', boneCount: bones.length };
}
// Rebuild tu meshBounds {min,max,parts} — suy landmark tu bbox+parts
// (ti le profile human), roi goi rebuildSkeletonFromLandmarks.
export function rebuildSkeletonFromMeshBounds(meshBounds) {
  if (!meshBounds || !Array.isArray(meshBounds.min) || !Array.isArray(meshBounds.max)) {
    throw new Error('a1-complete: meshBounds phai co min/max');
  }
  const { min, max } = meshBounds;
  const h = max[1] - min[1];
  const cx = (min[0] + max[0]) / 2, cz = (min[2] + max[2]) / 2, gy = min[1];
  const parts = meshBounds.parts || {};
  const boxC = (p) => p && Array.isArray(p.min) && Array.isArray(p.max)
    ? [(p.min[0] + p.max[0]) / 2, (p.min[1] + p.max[1]) / 2, (p.min[2] + p.max[2]) / 2] : null;
  const lm = {
    hipsCenter: [cx, gy + 0.53 * h, cz],
    spine: [cx, gy + 0.68 * h, cz],
    chest: [cx, gy + 0.80 * h, cz],
    neck: [cx, gy + 0.87 * h, cz],
    headCenter: boxC(parts.head) || [cx, gy + 0.93 * h, cz],
  };
  for (const side of ['L', 'R']) {
    const s = side === 'L' ? -1 : 1;
    const armC = boxC(parts[`arm_${side}`]);
    const legC = boxC(parts[`leg_${side}`]);
    lm[`shoulder_${side}`] = [cx + s * 0.11 * h, gy + 0.82 * h, cz];
    lm[`elbow_${side}`] = armC ? [armC[0], gy + 0.66 * h, cz] : [cx + s * 0.20 * h, gy + 0.66 * h, cz];
    lm[`wrist_${side}`] = armC ? [armC[0], gy + 0.50 * h, cz] : [cx + s * 0.21 * h, gy + 0.50 * h, cz];
    lm[`hip_${side}`] = [cx + s * 0.05 * h, gy + 0.53 * h, cz];
    lm[`knee_${side}`] = legC ? [legC[0], gy + 0.28 * h, cz] : [cx + s * 0.05 * h, gy + 0.28 * h, cz];
    lm[`ankle_${side}`] = [cx + s * 0.05 * h, gy + 0.04 * h, cz];
    lm[`toe_${side}`] = [cx + s * 0.05 * h, gy + 0.01 * h, cz + 0.08 * h];
  }
  const skel = rebuildSkeletonFromLandmarks(lm, 'human');
  skel.source = 'meshBounds';
  skel.heightM = h;
  return skel;
}

// ---- 71/72/90/94/97/98/99: detection do that -----------------------------
// 71 — Auto Character Detection: nhan vat = co bbox dung + dau + than +
// chi. Tra score 0..1 + ly do. KHONG phai AI anh/video.
export function detectCharacter(meshBounds) {
  if (!meshBounds || !Array.isArray(meshBounds.min) || !Array.isArray(meshBounds.max)) {
    throw new Error('a1-complete: meshBounds phai co min/max');
  }
  const { min, max } = meshBounds;
  const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  const heightM = size[1];
  const parts = meshBounds.parts || {};
  const has = (n) => !!(parts[n] && Array.isArray(parts[n].min) && Array.isArray(parts[n].max));
  const partH = (n) => has(n) ? parts[n].max[1] - parts[n].min[1] : 0;
  const checks = [];
  let score = 0;
  const push = (ok, w, label) => { checks.push({ label, ok }); if (ok) score += w; };
  push(heightM > 0.2, 0.2, `cao ${heightM.toFixed(2)}m > 0.2m`);
  push(size[1] > size[0] && size[1] > size[2], 0.15, 'cao hon rong/sau (dung thang)');
  push(has('head'), 0.2, 'co part head');
  push(has('torso'), 0.15, 'co part torso');
  push(has('arm_L') || has('arm_R'), 0.15, 'co part tay');
  push(has('leg_L') || has('leg_R'), 0.15, 'co part chan');
  const headRatio = heightM > 0 ? partH('head') / heightM : 0;
  const limbCount = ['arm_L', 'arm_R', 'leg_L', 'leg_R'].filter(has).length;
  return {
    isCharacter: score >= 0.6, score: Math.round(score * 100) / 100, heightM,
    size, headRatio: Math.round(headRatio * 1000) / 1000, limbCount, checks,
    kind: score >= 0.6 ? 'character' : 'unknown',
    method: 'bbox+parts (khong phai AI anh/video)',
  };
}
// 72 — Human Body Detection: phan biet nguoi/vat bang ti le do that.
export function detectHumanBody(meshBounds) {
  const base = detectCharacter(meshBounds);
  const { min, max } = meshBounds;
  const heightM = max[1] - min[1];
  const parts = meshBounds.parts || {};
  const has = (n) => !!(parts[n] && Array.isArray(parts[n].min) && Array.isArray(parts[n].max));
  const partH = (n) => has(n) ? parts[n].max[1] - parts[n].min[1] : 0;
  const headRatio = heightM > 0 ? partH('head') / heightM : 0;
  const legRatio = heightM > 0 ? partH('leg_L') / heightM : 0;
  const checks = [
    { label: 'headRatio 0.10–0.20', ok: headRatio >= 0.10 && headRatio <= 0.20, value: headRatio },
    { label: 'legRatio 0.40–0.60', ok: legRatio >= 0.40 && legRatio <= 0.60, value: legRatio },
    { label: 'du 2 tay + 2 chan', ok: ['arm_L', 'arm_R', 'leg_L', 'leg_R'].every(has), value: base.limbCount },
    { label: 'cao 0.5–2.5m', ok: heightM >= 0.5 && heightM <= 2.5, value: heightM },
  ];
  const passed = checks.filter((c) => c.ok).length;
  const score = passed / checks.length;
  return {
    isHuman: base.isCharacter && score >= 0.75, score: Math.round(score * 100) / 100,
    headRatio: Math.round(headRatio * 1000) / 1000, legRatio: Math.round(legRatio * 1000) / 1000,
    heightM, checks, method: 'ti le hinh hoc (khong phai AI anh/video)',
  };
}
// 90 — Thigh Detection: dai dui = |hip -> knee| do that, 2 ben + doi xung.
export function measureThigh(landmarks) {
  const P = (k) => {
    const v = landmarks[k];
    if (!v) return null;
    const p = Array.isArray(v) ? v : v.pos;
    return p && p.length === 3 ? p : null;
  };
  const out = { lengthM: {}, symmetryMm: null, confidence: 0 };
  let conf = 0, n = 0;
  for (const side of ['L', 'R']) {
    const hip = P(`hip_${side}`) || P('hipsCenter');
    const knee = P(`knee_${side}`);
    if (hip && knee) {
      out.lengthM[side] = Math.round(dist(hip, knee) * 10000) / 10000;
      conf += (landmarks[`hip_${side}`]?.confidence ?? landmarks[`knee_${side}`]?.confidence ?? 0.7);
      n += 1;
    }
  }
  if (out.lengthM.L !== undefined && out.lengthM.R !== undefined) {
    out.symmetryMm = Math.round(Math.abs(out.lengthM.L - out.lengthM.R) * 1000 * 10) / 10;
  }
  out.confidence = n ? Math.round((conf / n) * 100) / 100 : 0;
  out.measured = n;
  return out;
}
// 94 — Toe Detection: ngon chan = tiep tu ankle theo huong ban chan.
export function measureToe(landmarks) {
  const P = (k) => {
    const v = landmarks[k];
    if (!v) return null;
    const p = Array.isArray(v) ? v : v.pos;
    return p && p.length === 3 ? p : null;
  };
  const out = { toes: {}, confidence: 0 };
  let conf = 0, n = 0;
  for (const side of ['L', 'R']) {
    const toe = P(`toe_${side}`);
    const ankle = P(`ankle_${side}`);
    if (toe) {
      out.toes[side] = { pos: [...toe], source: 'measured', confidence: landmarks[`toe_${side}`]?.confidence ?? 0.6 };
    } else if (ankle) {
      // Suy tiep: ngon chan nam truoc ankle ~0.12m, sat dat.
      out.toes[side] = { pos: [ankle[0], Math.max(0, ankle[1] - 0.03), ankle[2] + 0.12], source: 'inferred:foot', confidence: 0.5 };
    }
    if (out.toes[side]) { conf += out.toes[side].confidence; n += 1; }
  }
  out.confidence = n ? Math.round((conf / n) * 100) / 100 : 0;
  out.measured = n;
  return out;
}
// 97 — Joint Orientation Estimation: truc hinge do tu huong xuong that
// (roll suy tu huong xuong; so voi truc profile bang dot product).
export function estimateJointOrientation(bones, profileHinge = {}) {
  const map = bonesMap(bones);
  const out = [];
  for (const b of bones) {
    const { head, tail } = boneHeadTail(b, map);
    const dir = norm(sub(tail, head));
    const local = boneLocalAxes(b, map);
    const hingeKey = Object.keys(profileHinge).find((k) => b.name.toLowerCase().includes(k.toLowerCase()));
    const profAxis = hingeKey ? profileHinge[hingeKey] : null;
    // Truc hinge uoc luong = truc local Z (vuong goc mat phang gap X-Y).
    const hingeAxis = local.z;
    const hingeDot = profAxis ? Math.abs(dot(hingeAxis, norm(profAxis))) : null;
    out.push({
      bone: b.name, direction: dir.map((v) => Math.round(v * 1000) / 1000),
      rollDeg: local.rollDeg, hingeAxis: hingeAxis.map((v) => Math.round(v * 1000) / 1000),
      hingeDotVsProfile: hingeDot === null ? null : Math.round(hingeDot * 1000) / 1000,
      measured: true,
    });
  }
  return out;
}
// 98 — Body Axis Detection: tam bbox do that; Y len + Z mat la quy uoc.
export function detectBodyAxis(meshBounds) {
  if (!meshBounds || !Array.isArray(meshBounds.min) || !Array.isArray(meshBounds.max)) {
    throw new Error('a1-complete: meshBounds phai co min/max');
  }
  const { min, max } = meshBounds;
  const centerX = (min[0] + max[0]) / 2;
  const centerZ = (min[2] + max[2]) / 2;
  const heightM = max[1] - min[1];
  return {
    centerX: Math.round(centerX * 10000) / 10000, centerZ: Math.round(centerZ * 10000) / 10000,
    center: [centerX, (min[1] + max[1]) / 2, centerZ], up: [0, 1, 0], facing: [0, 0, 1],
    heightM, groundY: min[1], measured: ['centerX', 'centerZ', 'heightM', 'groundY'],
    assumed: ['up=+Y', 'facing=+Z'],
  };
}
// 99 — Root Position Detection: goc = hipsCenter + mat dat min.y.
export function detectRootPosition(meshBounds, landmarks = null) {
  const axis = detectBodyAxis(meshBounds);
  let hipsCenter = null;
  if (landmarks) {
    const v = landmarks.hipsCenter;
    const p = v ? (Array.isArray(v) ? v : v.pos) : null;
    if (p && p.length === 3) hipsCenter = [...p];
  }
  if (!hipsCenter) hipsCenter = [axis.centerX, axis.groundY + 0.53 * axis.heightM, axis.centerZ];
  const root = [hipsCenter[0], axis.groundY, hipsCenter[2]];
  return { root, hipsCenter, groundY: axis.groundY, heightM: axis.heightM, measured: !!landmarks?.hipsCenter };
}
// Bao cao detection tong hop cho panel: 1 ham tra het so do.
export function measureDetectionReport(meshBounds, landmarks = null) {
  const character = detectCharacter(meshBounds);
  const human = detectHumanBody(meshBounds);
  const axis = detectBodyAxis(meshBounds);
  const root = detectRootPosition(meshBounds, landmarks);
  const thigh = landmarks ? measureThigh(landmarks) : null;
  const toe = landmarks ? measureToe(landmarks) : null;
  return { character, human, axis, root, thigh, toe };
}

// ---- 105–109/112/119/122/123/126–132/134: generators ----------------------
// Profile bones: {name, parent, pos:[x,y,z] (tuyet doi nhu profile 03-06),
// lengthM, role?}. Generator tra {kind, bones:[{name,parent,head,tail,pos,
// lengthM,role}], count} — xuong that, co vi tri.
function profileBones(profile) {
  if (!profile || !Array.isArray(profile.bones) || profile.bones.length === 0) {
    throw new Error('a1-complete: profile phai co bones[] khong rong');
  }
  return profile.bones;
}
function genBone(b, role, parentOverride = undefined, headOverride = undefined, tailOverride = undefined, absHeads = null, childrenMap = null) {
  const head = headOverride || (absHeads && absHeads[b.name]) || b.head || b.pos || [0, 0, 0];
  let tail = tailOverride;
  if (!tail) {
    // Tail = huong ve con dau tien (head tuyet doi), dai = lengthM.
    const kid = childrenMap && childrenMap[b.name] && childrenMap[b.name][0];
    if (kid && absHeads && absHeads[kid]) {
      const d = norm(sub(absHeads[kid], head));
      tail = len(d) > 1e-12 ? add(head, scale(d, b.lengthM || dist(head, absHeads[kid]))) : add(head, [0, b.lengthM || 0.1, 0]);
    } else tail = add(head, [0, b.lengthM || 0.1, 0]);
  }
  return { name: b.name, parent: parentOverride !== undefined ? parentOverride : (b.parent ?? null),
    head: [...head], tail: [...tail], pos: [...head], lengthM: b.lengthM || dist(head, tail), rollDeg: b.rollDeg || 0, role };
}
function genFromProfile(profile, kind, role, pick) {
  const absHeads = profileAbsoluteHeads(profile);
  const childrenMap = {};
  for (const b of profile.bones) {
    if (b.parent && !childrenMap[b.parent]) childrenMap[b.parent] = [];
    if (b.parent) childrenMap[b.parent].push(b.name);
  }
  const bones = profileBones(profile).filter(pick).map((b) => genBone(b, role, undefined, undefined, undefined, absHeads, childrenMap));
  return { kind, role, bones, count: bones.length };
}
// 105 — Animation skeleton: xuong + clip procedural cua profile.
export function generateAnimationSkeleton(profile) {
  const base = genFromProfile(profile, 'animation', 'deform', () => true);
  base.clips = Array.isArray(profile.clips) ? [...profile.clips] : [];
  base.clipCount = base.clips.length;
  return base;
}
// 106 — Deform skeleton: chi xuong deform.
export function generateDeformSkeleton(profile) {
  return genFromProfile(profile, 'deform', 'deform', (b) => (b.role || 'deform') === 'deform');
}
// 107 — Control skeleton: control theo tung xuong deform + root control.
export function generateControlSkeleton(profile) {
  const bones = profileBones(profile);
  const absHeads = profileAbsoluteHeads(profile);
  const childrenMap = {};
  for (const b of bones) {
    if (b.parent && !childrenMap[b.parent]) childrenMap[b.parent] = [];
    if (b.parent) childrenMap[b.parent].push(b.name);
  }
  const out = bones.map((b) => {
    const c = genBone(b, 'control', undefined, undefined, undefined, absHeads, childrenMap);
    c.name = `CTRL_${b.name}`;
    c.target = b.name;
    return c;
  });
  out.unshift({ name: 'CTRL_root', parent: null, head: [0, 0, 0], tail: [0, 0.1, 0], pos: [0, 0, 0], lengthM: 0.1, rollDeg: 0, role: 'control', target: 'hips' });
  return { kind: 'control', role: 'control', bones: out, count: out.length };
}
// 108 — Mechanism skeleton: xuong mechanism (IK/pole/helper co che).
export function generateMechanismSkeleton(profile) {
  const mech = ['pole', 'ik'];
  const bones = profileBones(profile).filter((b) => /pole|ik|target/i.test(b.name) || mech.includes(b.role));
  const extra = (profile.ikChains ? Object.values(profile.ikChains) : []).map((c) => ({
    name: `MCH_pole_${c.root || 'chain'}`, parent: c.root || null,
    head: c.pole || [0, 1, 0], tail: add(c.pole || [0, 1, 0], [0, 0.1, 0]),
    pos: c.pole || [0, 1, 0], lengthM: 0.1, rollDeg: 0, role: 'mechanism',
  }));
  const all = [...bones.map((b) => genBone(b, 'mechanism')), ...extra];
  return { kind: 'mechanism', role: 'mechanism', bones: all, count: all.length };
}
// 109 — Helper skeleton: xuong helper (roll/twist/end).
export function generateHelperSkeleton(profile) {
  const absHeads = profileAbsoluteHeads(profile);
  const childrenMap = {};
  for (const b of profileBones(profile)) {
    if (b.parent && !childrenMap[b.parent]) childrenMap[b.parent] = [];
    if (b.parent) childrenMap[b.parent].push(b.name);
  }
  const bones = profileBones(profile).filter((b) => /twist|roll|helper|end/i.test(b.name) || b.role === 'helper');
  const out = bones.map((b) => genBone(b, 'helper', undefined, undefined, undefined, absHeads, childrenMap));
  // Them helper twist cho tay/chan neu chua co.
  const absHeadsH = profileAbsoluteHeads(profile);
  for (const b of profileBones(profile)) {
    if (/^(upperArm|lowerArm|upperLeg|lowerLeg)_/.test(b.name) && !out.some((x) => x.name === `HLP_twist_${b.name}`)) {
      const hp = absHeadsH[b.name] || [0, 0, 0];
      out.push({ name: `HLP_twist_${b.name}`, parent: b.name, head: [...hp],
        tail: add(hp, [0, (b.lengthM || 0.1) / 2, 0]), pos: [...hp],
        lengthM: (b.lengthM || 0.1) / 2, rollDeg: 0, role: 'helper' });
    }
  }
  return { kind: 'helper', role: 'helper', bones: out, count: out.length };
}
// 112 — Neck chain: chia neck->head thanh N doan noi suy that.
export function generateNeckChain(profile, segments = 2) {
  if (!Number.isInteger(segments) || segments < 1 || segments > 5) {
    throw new Error('a1-complete: segments phai la so nguyen 1..5');
  }
  const bones = profileBones(profile);
  const neck = bones.find((b) => b.name === 'neck');
  const head = bones.find((b) => b.name === 'head');
  if (!neck || !head) throw new Error('a1-complete: profile thieu neck/head');
  const absHeads = profileAbsoluteHeads(profile);
  const start = absHeads.neck;
  const end = absHeads.head;
  const out = [];
  for (let i = 0; i < segments; i++) {
    const t0 = i / segments, t1 = (i + 1) / segments;
    const h = [0, 1, 2].map((k) => start[k] + (end[k] - start[k]) * t0);
    const t = [0, 1, 2].map((k) => start[k] + (end[k] - start[k]) * t1);
    out.push({ name: segments === 1 ? 'neck' : `neck_${i + 1}`, parent: i === 0 ? (neck.parent ?? null) : `neck_${i}`,
      head: h, tail: t, pos: h, lengthM: dist(h, t), rollDeg: 0, role: 'deform' });
  }
  out.push({ name: 'head', parent: segments === 1 ? 'neck' : `neck_${segments}`,
    head: [...end], tail: add(end, [0, 0.12, 0]), pos: [...end], lengthM: 0.12, rollDeg: 0, role: 'deform' });
  return { kind: 'neck-chain', role: 'deform', bones: out, count: out.length, segments };
}
// 119 — Roll bones: xuong roll doc chain (vd tay: upperArm->hand).
export function generateRollBones(profile, chainBones, rolls = 2) {
  if (!Array.isArray(chainBones) || chainBones.length < 2) throw new Error('a1-complete: chainBones can it nhat 2 xuong');
  if (!Number.isInteger(rolls) || rolls < 1 || rolls > 4) throw new Error('a1-complete: rolls phai la so nguyen 1..4');
  const map = {};
  for (const b of profileBones(profile)) map[b.name] = b;
  const absHeads = profileAbsoluteHeads(profile);
  const out = [];
  for (let i = 0; i < chainBones.length - 1; i++) {
    const a = map[chainBones[i]], b = map[chainBones[i + 1]];
    if (!a || !b) throw new Error(`a1-complete: chain thieu bone ${!a ? chainBones[i] : chainBones[i + 1]}`);
    const ha = absHeads[a.name], hb = absHeads[b.name];
    for (let r = 0; r < rolls; r++) {
      const t = (r + 1) / (rolls + 1);
      const h = [0, 1, 2].map((k) => ha[k] + (hb[k] - ha[k]) * t);
      out.push({ name: `ROLL_${a.name}_${r + 1}`, parent: a.name, head: h,
        tail: add(h, scale(norm(sub(hb, ha)), (a.lengthM || 0.1) / (rolls + 1))),
        pos: h, lengthM: (a.lengthM || 0.1) / (rolls + 1), rollDeg: (r + 1) * (90 / rolls), role: 'mechanism' });
    }
  }
  return { kind: 'roll-bones', role: 'mechanism', bones: out, count: out.length, chain: [...chainBones] };
}
// 122/123 — Master + Global controls.
export function generateMasterControls(profile) {
  const absHeads = profileAbsoluteHeads(profile);
  const hp = absHeads.hips || [0, 0.95, 0];
  const bones = [
    { name: 'MASTER', parent: null, head: [0, 0, 0], tail: [0, 0.1, 0], pos: [0, 0, 0], lengthM: 0.1, rollDeg: 0, role: 'control' },
    { name: 'CTRL_root', parent: 'MASTER', head: [0, 0, 0], tail: [0, 0.1, 0], pos: [0, 0, 0], lengthM: 0.1, rollDeg: 0, role: 'control' },
    { name: 'CTRL_hips', parent: 'CTRL_root', head: [...hp], tail: add(hp, [0, 0.1, 0]), pos: [...hp], lengthM: 0.1, rollDeg: 0, role: 'control', target: 'hips' },
  ];
  return { kind: 'master-controls', role: 'control', bones, count: bones.length };
}
export function generateGlobalControls(profile) {
  const m = generateMasterControls(profile);
  m.bones.push({ name: 'CTRL_global_move', parent: 'MASTER', head: [0, 0, 0], tail: [0, 0.2, 0], pos: [0, 0, 0], lengthM: 0.2, rollDeg: 0, role: 'control' });
  m.bones.push({ name: 'CTRL_global_rot', parent: 'MASTER', head: [0, 0, 0], tail: [0, 0, 0.2], pos: [0, 0, 0], lengthM: 0.2, rollDeg: 0, role: 'control' });
  m.kind = 'global-controls';
  m.count = m.bones.length;
  return m;
}
// 126–132/185/187/188 — Controls theo bo phan (1 ham chung + wrapper ten).
const PART_CONTROL_MAP = {
  foot: ['foot_L', 'foot_R', 'toe_L', 'toe_R'],
  body: ['hips', 'spine', 'chest'],
  head: ['neck', 'head'],
  shoulder: ['shoulder_L', 'shoulder_R'],
  elbow: ['lowerArm_L', 'lowerArm_R'],
  knee: ['lowerLeg_L', 'lowerLeg_R'],
  toe: ['toe_L', 'toe_R'],
  spine: ['spine', 'chest'],
};
export function generatePartControls(profile, part) {
  const names = PART_CONTROL_MAP[part];
  if (!names) throw new Error(`a1-complete: part phai la 1 trong ${Object.keys(PART_CONTROL_MAP).join('/')}`);
  const map = {};
  for (const b of profileBones(profile)) map[b.name] = b;
  const absHeads = profileAbsoluteHeads(profile);
  const childrenMap = {};
  for (const b of profileBones(profile)) {
    if (b.parent && !childrenMap[b.parent]) childrenMap[b.parent] = [];
    if (b.parent) childrenMap[b.parent].push(b.name);
  }
  const bones = [];
  for (const n of names) {
    const b = map[n];
    if (!b) continue;
    const c = genBone(b, 'control', undefined, undefined, undefined, absHeads, childrenMap);
    c.name = `CTRL_${n}`;
    c.target = n;
    bones.push(c);
  }
  return { kind: `${part}-controls`, role: 'control', part, bones, count: bones.length, missing: names.filter((n) => !map[n]) };
}
export function generateFootControls(profile) { return generatePartControls(profile, 'foot'); }
export function generateBodyControls(profile) { return generatePartControls(profile, 'body'); }
export function generateHeadControls(profile) { return generatePartControls(profile, 'head'); }
export function generateShoulderControls(profile) { return generatePartControls(profile, 'shoulder'); }
export function generateElbowControls(profile) { return generatePartControls(profile, 'elbow'); }
export function generateKneeControls(profile) { return generatePartControls(profile, 'knee'); }
export function generateToeControls(profile) { return generatePartControls(profile, 'toe'); }
export function generateSpineControls(profile) { return generatePartControls(profile, 'spine'); }
// 134 — Deformation helpers: helper deform theo role.
export function generateDeformationHelpers(profile) {
  const h = generateHelperSkeleton(profile);
  h.kind = 'deformation-helpers';
  return h;
}

// ---- 181–184: auto setup 1 ham -------------------------------------------
// 181 — Auto IK Setup: 1 ham tra toan bo chain + target + pole.
export function autoIkSetup(profile) {
  const bones = profileBones(profile);
  const map = {};
  for (const b of bones) map[b.name] = b;
  const absHeads = profileAbsoluteHeads(profile);
  const chains = profile.ikChains || {};
  const out = { chains: [], targets: [], poles: [], count: 0 };
  for (const [key, c] of Object.entries(chains)) {
    const root = map[c.root], mid = map[c.mid], end = map[c.end];
    if (!root || !mid || !end) continue;
    // Do dai doan = lengthM cua xuong dau doan (pos profile la offset tuong
    // doi, khoang cach pos khong phai do dai doan — nhu 41 buildFkChain).
    const lengths = [root.lengthM || 0.3, mid.lengthM || 0.3];
    const effName = c.effector || c.end;
    out.chains.push({ name: key, root: c.root, mid: c.mid, end: c.end, effector: effName, lengths, pole: c.pole || null });
    out.targets.push({ name: `IK_${effName}`, bone: effName,
      position: [...(absHeads[effName] || [0, 0, 0])], home: [...(absHeads[effName] || [0, 0, 0])] });
    if (c.pole) out.poles.push({ name: `POLE_${key}`, chain: key, position: [...c.pole], home: [...c.pole] });
  }
  out.count = out.chains.length;
  return out;
}
// 182 — Auto FK Setup: control FK cho moi xuong deform.
export function autoFkSetup(profile) {
  const bones = profileBones(profile);
  const controls = bones.map((b) => ({ bone: b.name, shape: /hand|foot/.test(b.name) ? 'arrow' : /shoulder|neck|head|hips/.test(b.name) ? 'sphere' : /upper/.test(b.name) ? 'circle' : 'square',
    visible: true, weight: 1 }));
  return { controls, count: controls.length, mode: 'fk' };
}
// 183 — Auto IK/FK Controls: blend state + snap + controls ca 2 mode.
export function autoIkFkControls(profile) {
  const ik = autoIkSetup(profile);
  const fk = autoFkSetup(profile);
  return {
    mode: 'fk', blend: 0,
    ikChains: ik.chains, ikTargets: ik.targets, poles: ik.poles,
    fkControls: fk.controls, count: ik.chains.length + fk.controls.length,
    snap: { ikToFk: true, fkToIk: true },
  };
}
// 184 — Auto Pole Vector Setup: pole tinh tu tu the that (mid joint lech
// khoi duong root->end theo huong vuong goc, do dai = 0.5 * chieu dai chain).
export function autoPoleVectorSetup(profile, posePoints = null) {
  const bones = profileBones(profile);
  const map = {};
  for (const b of bones) map[b.name] = b;
  const absHeads = profileAbsoluteHeads(profile);
  const chains = profile.ikChains || {};
  const poles = [];
  for (const [key, c] of Object.entries(chains)) {
    const root = map[c.root], mid = map[c.mid], end = map[c.end];
    if (!root || !mid || !end) continue;
    const rp = (posePoints && posePoints[c.root]) || absHeads[c.root];
    const mp = (posePoints && posePoints[c.mid]) || absHeads[c.mid];
    const ep = (posePoints && posePoints[c.end]) || absHeads[c.end];
    const axis = norm(sub(ep, rp));
    const perp = sub(sub(mp, rp), scale(axis, dot(sub(mp, rp), axis)));
    const dir = len(perp) > 1e-6 ? norm(perp) : [0, 0, -1];
    const chainLen = dist(rp, mp) + dist(mp, ep);
    const pos = add(mp, scale(dir, Math.max(0.15, chainLen * 0.5)));
    poles.push({ name: `POLE_${key}`, chain: key, position: pos.map((v) => Math.round(v * 10000) / 10000),
      home: pos.map((v) => Math.round(v * 10000) / 10000),
      offsetFromMidM: Math.round(dist(mp, pos) * 10000) / 10000, computedFromPose: !!posePoints });
  }
  return { poles, count: poles.length };
}
// 199 — Symmetry-Based Rig: do doi xung that tu landmark cap L/R (mm).
export function measureSymmetryRig(landmarks) {
  const P = (k) => {
    const v = landmarks[k];
    if (!v) return null;
    const p = Array.isArray(v) ? v : v.pos;
    return p && p.length === 3 ? p : null;
  };
  const pairs = [['shoulder', 'shoulder_L', 'shoulder_R'], ['elbow', 'elbow_L', 'elbow_R'],
    ['wrist', 'wrist_L', 'wrist_R'], ['hip', 'hip_L', 'hip_R'], ['knee', 'knee_L', 'knee_R'],
    ['ankle', 'ankle_L', 'ankle_R'], ['toe', 'toe_L', 'toe_R']];
  const axis = landmarks.hipsCenter ? (Array.isArray(landmarks.hipsCenter) ? landmarks.hipsCenter : landmarks.hipsCenter.pos) : null;
  const cx = axis ? axis[0] : 0;
  const rows = [];
  for (const [label, l, r] of pairs) {
    const lp = P(l), rp = P(r);
    if (!lp || !rp) { rows.push({ label, errorMm: null, measured: false }); continue; }
    // Doi xung qua mat phang x=cx: diem L phan xa phai trung R.
    const mirrored = [2 * cx - lp[0], lp[1], lp[2]];
    const errMm = Math.round(dist(mirrored, rp) * 1000 * 10) / 10;
    rows.push({ label, errorMm: errMm, measured: true });
  }
  const errs = rows.filter((x) => x.measured).map((x) => x.errorMm);
  const mean = errs.length ? Math.round((errs.reduce((a, b) => a + b, 0) / errs.length) * 10) / 10 : null;
  const max = errs.length ? Math.max(...errs) : null;
  return { pairs: rows, meanErrMm: mean, maxErrMm: max, measuredPairs: errs.length,
    symmetric: max !== null && max <= 20, thresholdMm: 20 };
}

// ---- Panel UI (giong pattern 22-ui-ikfk: chi tao DOM khi duoc goi) --------
// registerA23Panel(root, ctx) — root: element chua panel; ctx: {profile,
// meshBounds, landmarks, document?}. Tra panel element hoac null neu
// khong co document. Nut bam chay ham that va hien ket qua do duoc.
export function registerA23Panel(root, ctx = {}) {
  const doc = (root && root.ownerDocument) || (typeof document !== 'undefined' ? document : null);
  if (!doc || !root || typeof root.appendChild !== 'function') return null;
  const profile = ctx.profile || null;
  const section = doc.createElement('section');
  section.setAttribute('data-a23', 'a1');
  section.style.cssText = 'border:1px solid #888;padding:10px;margin:8px 0;font-size:14px';
  const h = doc.createElement('h3');
  h.textContent = 'RIGA 2.3 — A1: Bone Factory + Auto-Rig (hoan thien 🟡→✅)';
  section.appendChild(h);
  const out = doc.createElement('pre');
  out.style.cssText = 'white-space:pre-wrap;background:#111;color:#eee;padding:8px;min-height:60px';
  out.textContent = 'Chua chay. Bam nut de do that tren profile/mesh hien tai.';
  const show = (label, value) => { out.textContent = `${label}\n${JSON.stringify(value, null, 2)}`; };
  const btn = (label, fn) => {
    const b = doc.createElement('button');
    b.textContent = label;
    b.style.cssText = 'margin:2px;padding:6px 10px';
    b.addEventListener('click', () => {
      try { const v = fn(); show(label, v); } catch (e) { show(`${label} — LOI`, { error: e.message }); }
    });
    section.appendChild(b);
  };
  btn('Truc local/world (34/35)', () => {
    if (!profile) throw new Error('can ctx.profile');
    const map = bonesMap(profile.bones);
    const b = profile.bones.find((x) => x.name === 'upperArm_L') || profile.bones[0];
    const local = boneLocalAxes(b, map);
    const world = boneWorldAxes(b, map);
    return { bone: b.name, localY: local.y.map((v) => +v.toFixed(3)), worldY: world.y.map((v) => +v.toFixed(3)),
      dotXY: +dot(local.x, local.y).toFixed(6), lenY: +len(local.y).toFixed(6) };
  });
  btn('Detection (71/72/90/94/98/99)', () => {
    if (!ctx.meshBounds) throw new Error('can ctx.meshBounds');
    return measureDetectionReport(ctx.meshBounds, ctx.landmarks || null);
  });
  btn('Doi xung rig (199)', () => {
    if (!ctx.landmarks) throw new Error('can ctx.landmarks');
    return measureSymmetryRig(ctx.landmarks);
  });
  btn('Auto IK/FK/Pole (181–184)', () => {
    if (!profile) throw new Error('can ctx.profile');
    return { ik: autoIkSetup(profile), fk: autoFkSetup(profile), pole: autoPoleVectorSetup(profile) };
  });
  btn('Generators (105–109/112/119/122/123)', () => {
    if (!profile) throw new Error('can ctx.profile');
    return {
      animation: generateAnimationSkeleton(profile).count,
      deform: generateDeformSkeleton(profile).count,
      control: generateControlSkeleton(profile).count,
      mechanism: generateMechanismSkeleton(profile).count,
      helper: generateHelperSkeleton(profile).count,
      neckChain2: generateNeckChain(profile, 2).count,
      rollArm: generateRollBones(profile, ['upperArm_L', 'lowerArm_L', 'hand_L'], 2).count,
      master: generateMasterControls(profile).count,
      global: generateGlobalControls(profile).count,
    };
  });
  btn('Rebuild tu mesh (65)', () => {
    if (!ctx.meshBounds) throw new Error('can ctx.meshBounds');
    const s = rebuildSkeletonFromMeshBounds(ctx.meshBounds);
    return { boneCount: s.boneCount, heightM: s.heightM, bones: s.bones.map((b) => b.name) };
  });
  section.appendChild(out);
  root.appendChild(section);
  return section;
}
