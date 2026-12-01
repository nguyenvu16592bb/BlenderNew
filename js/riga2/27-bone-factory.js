// 27-bone-factory.js — RIGA 2.1 (nhom A1: Bone Factory + Auto-Rig)
// Lam gi: thao tac XUONG THUAN tren cay xuong dang {bones:[...]} (pos = vi tri
//   DAU xuong TUYET DOI, Y len, goc dat y=0, don vi met, roll do) hoac profile
//   CONTRACT (pos tuong doi cha -> chuyen doi qua profileToSkeleton).
//   create/child/parent/insert/duplicate/delete/rename/mirror/connect/
//   disconnect/separate/merge/split/extend/extrude/subdivide/chain/segment,
//   xương theo role (helper/deform/control/mechanism/master/root/end),
//   set length/head/tail/roll/orientation/inherit/lock, validateSkeleton.
// Gioi han:
//   - KHONG import 'three', KHONG DOM, KHONG fetch/localStorage, toan thuan.
//   - Moi ham tra ban copy moi + {ok, errors[]} khi loi; KHONG mutate input.
//   - Huong xuong = tu dau xuong toi dau xuong con dau tien; neu khong co con
//     thi huong tu cha toi xuong; neu khong co ca hai thi [0,1,0].
//     Tail = pos + dir * lengthM.
//   - setBoneOrientation tinh roll tu huong theo quy uoc mat phang truoc:
//     rollDeg = atan2(dir.x, dir.y) (do, wrap ve (-180,180]); day KHONG phai
//     dinh huong 3D day du (can quaternion) — chi la roll suy tu huong.
//   - Quy uoc trai/phai theo profile 03-06: _L o phia -X, _R o phia +X
//     (module 07 suy landmark nguoc lai: L o +X — khong dong nhat san,
//     xem ghi chu o 27b-autorig-config.js; mirror luon doi _L<->_R + dao x).
//   - Khong co skin/weight, khong co mesh: day la cay xuong du lieu thuan.

function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function isVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
}
function isNum(n) { return typeof n === 'number' && Number.isFinite(n); }
function wrapDeg(a) { return ((a + 180) % 360 + 360) % 360 - 180; }
function vAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function vSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vScale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function vLen(a) { return Math.hypot(a[0], a[1], a[2]); }
function vNorm(a) {
  const l = vLen(a);
  if (l < 1e-12) return null;
  return [a[0] / l, a[1] / l, a[2] / l];
}
function vLerp(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function vDist(a, b) { return vLen(vSub(a, b)); }

// Vai tro xuong (role) + metadata mac dinh.
export const BONE_ROLES = Object.freeze({
  bone: { label: 'Bone', color: '#adb5bd', description: 'Xương thường.' },
  helper: { label: 'Helper Bone', color: '#8ecae6', description: 'Xương phụ trợ, không deform trực tiếp.' },
  deform: { label: 'Deform Bone', color: '#ffb703', description: 'Xương biến dạng mesh (skin).' },
  control: { label: 'Control Bone', color: '#e63946', description: 'Xương điều khiển cho animator.' },
  mechanism: { label: 'Mechanism Bone', color: '#9d4edd', description: 'Xương cơ chế (IK/FK, ràng buộc).' },
  master: { label: 'Master Bone', color: '#06d6a0', description: 'Xương master toàn cục, parent của root.' },
  root: { label: 'Root Bone', color: '#118ab2', description: 'Xương gốc, parent của hips.' },
  end: { label: 'End Bone', color: '#6c757d', description: 'Xương cuối chuỗi (đánh dấu đuôi).' },
});

// --- Chuan hoa / chuyen doi -----------------------------------------------

function normalizeBone(raw, index) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`bone thứ ${index} phải là object`);
  }
  if (typeof raw.name !== 'string' || raw.name === '') {
    throw new Error(`bone thứ ${index} không có name hợp lệ`);
  }
  if (raw.pos !== undefined && !isVec3(raw.pos)) {
    throw new Error(`bone '${raw.name}': pos phải là [x, y, z] hữu hạn`);
  }
  if (raw.parent !== undefined && raw.parent !== null && typeof raw.parent !== 'string') {
    throw new Error(`bone '${raw.name}': parent phải là string hoặc null`);
  }
  if (raw.lengthM !== undefined && !isNum(raw.lengthM)) {
    throw new Error(`bone '${raw.name}': lengthM phải là số hữu hạn`);
  }
  if (raw.rollDeg !== undefined && !isNum(raw.rollDeg)) {
    throw new Error(`bone '${raw.name}': rollDeg phải là số hữu hạn`);
  }
  const b = deepCopy(raw);
  b.parent = b.parent ?? null;
  b.pos = isVec3(b.pos) ? [...b.pos] : [0, 0, 0];
  b.rollDeg = isNum(b.rollDeg) ? b.rollDeg : 0;
  b.lengthM = isNum(b.lengthM) ? b.lengthM : 0;
  if (!b.side) {
    if (b.name.endsWith('_L')) b.side = 'L';
    else if (b.name.endsWith('_R')) b.side = 'R';
    else b.side = 'C';
  }
  return b;
}

/**
 * normalizeSkeleton(input) => {skeleton}
 * input: skeleton {bones:[...]} | mang bones | cay long nhau {name,children[]}.
 * Deep copy; dien gia tri mac dinh (pos [0,0,0], rollDeg 0, lengthM 0 neu
 * thieu — lengthM 0 se bi validateSkeleton bao loi, khong tu sua).
 * Throw neu cau truc sai (khong phai cac dang tren, bone thieu name...).
 */
export function normalizeSkeleton(input) {
  if (Array.isArray(input)) {
    return { skeleton: { bones: input.map((b, i) => normalizeBone(b, i)) } };
  }
  if (input && typeof input === 'object') {
    if (Array.isArray(input.bones)) {
      const skel = deepCopy(input);
      skel.bones = skel.bones.map((b, i) => normalizeBone(b, i));
      return { skeleton: skel };
    }
    if (typeof input.name === 'string' && Array.isArray(input.children)) {
      return { skeleton: treeToSkeleton(input) };
    }
  }
  throw new Error('normalizeSkeleton: input phải là skeleton {bones:[]}, mảng bones, hoặc cây {name,children[]}');
}

/** createSkeleton(bones=[], meta={}) => skeleton moi (deep copy input). */
export function createSkeleton(bones = [], meta = {}) {
  const { skeleton } = normalizeSkeleton({ bones: deepCopy(bones), ...deepCopy(meta) });
  return skeleton;
}

/**
 * treeToSkeleton(rootNode) — lam phang cay long nhau {name,parent?,pos,...,
 * children:[...]} thanh {bones:[...]} (parent cua con = ten cha).
 * Throw neu trung ten.
 */
export function treeToSkeleton(rootNode) {
  const bones = [];
  const seen = new Set();
  const walk = (node, parentName) => {
    if (!node || typeof node.name !== 'string' || node.name === '') {
      throw new Error('treeToSkeleton: node cây thiếu name');
    }
    if (seen.has(node.name)) throw new Error(`treeToSkeleton: tên xương trùng: ${node.name}`);
    seen.add(node.name);
    const { children, ...rest } = node;
    bones.push(normalizeBone({ ...rest, parent: parentName ?? node.parent ?? null }, bones.length));
    if (Array.isArray(children)) for (const c of children) walk(c, node.name);
  };
  walk(rootNode, null);
  return { bones };
}

/**
 * skeletonToTree(skeleton) — cay long nhau {name,...,children:[...]} tu
 * skeleton phang (dung cho UI hien thi). Bone co parent thieu duoc coi la root.
 */
export function skeletonToTree(skeleton) {
  const { skeleton: skel } = normalizeSkeleton(skeleton);
  const byName = new Map();
  const nodes = skel.bones.map((b) => {
    const n = { ...deepCopy(b), children: [] };
    byName.set(b.name, n);
    return n;
  });
  const roots = [];
  for (const n of nodes) {
    if (n.parent && byName.has(n.parent)) byName.get(n.parent).children.push(n);
    else roots.push(n);
  }
  if (roots.length === 1) return roots[0];
  return { name: '__forest__', parent: null, pos: [0, 0, 0], rollDeg: 0, lengthM: 0, children: roots };
}

/**
 * profileToSkeleton(profile) — profile CONTRACT (pos TUONG DOI cha) ->
 * skeleton (pos TUYET DOI). Giu meta: id/kind/label/heightM/legCount/
 * armCount/proportions/hinge/ikChains/clips.
 */
export function profileToSkeleton(profile) {
  if (!profile || !Array.isArray(profile.bones) || profile.bones.length === 0) {
    throw new Error('profileToSkeleton: profile cần bones[] không rỗng');
  }
  const abs = new Map();
  const byName = new Map(profile.bones.map((b) => [b.name, b]));
  const resolve = (name, trail = []) => {
    if (abs.has(name)) return abs.get(name);
    if (trail.includes(name)) throw new Error(`profileToSkeleton: vòng parent: ${[...trail, name].join(' -> ')}`);
    const b = byName.get(name);
    if (!b) throw new Error(`profileToSkeleton: parent thiếu trong profile: ${name}`);
    const rel = isVec3(b.pos) ? b.pos : [0, 0, 0];
    let out;
    if (b.parent === null || b.parent === undefined) out = [...rel];
    else out = vAdd(resolve(b.parent, [...trail, name]), rel);
    abs.set(name, out);
    return out;
  };
  const bones = profile.bones.map((b, i) => normalizeBone({
    ...deepCopy(b),
    pos: resolve(b.name),
  }, i));
  const skel = { bones };
  for (const k of ['id', 'kind', 'label', 'heightM', 'legCount', 'armCount', 'proportions', 'hinge', 'ikChains', 'clips']) {
    if (profile[k] !== undefined) skel[k] = deepCopy(profile[k]);
  }
  return skel;
}

/**
 * skeletonToProfile(skeleton) — skeleton (pos TUYET DOI) -> profile CONTRACT
 * (pos TUONG DOI cha). heightM: lay tu meta neu co, khong thi uoc luong
 * = max y dau xuong + lengthM cua head (neu co).
 */
export function skeletonToProfile(skeleton) {
  const { skeleton: skel } = normalizeSkeleton(skeleton);
  const byName = new Map(skel.bones.map((b) => [b.name, b]));
  const bones = skel.bones.map((b) => {
    const rel = b.parent && byName.has(b.parent) ? vSub(b.pos, byName.get(b.parent).pos) : [...b.pos];
    return {
      name: b.name,
      parent: b.parent ?? null,
      pos: rel,
      rollDeg: b.rollDeg,
      hingeAxis: b.hingeAxis ?? null,
      minDeg: isNum(b.minDeg) ? b.minDeg : -120,
      maxDeg: isNum(b.maxDeg) ? b.maxDeg : 120,
      lengthM: b.lengthM,
      side: b.side ?? 'C',
    };
  });
  let heightM = skel.heightM;
  if (!isNum(heightM)) {
    let top = 0;
    for (const b of skel.bones) top = Math.max(top, b.pos[1] + (b.name === 'head' ? b.lengthM : 0));
    heightM = top;
  }
  return {
    id: skel.id ?? 'skeleton',
    kind: skel.kind ?? 'custom',
    label: skel.label ?? 'Skeleton',
    heightM,
    legCount: skel.legCount ?? 2,
    armCount: skel.armCount ?? 2,
    bones,
    hinge: deepCopy(skel.hinge ?? {
      elbow: { axis: 'z', minDeg: 0, maxDeg: 145 },
      knee: { axis: 'x', minDeg: 0, maxDeg: 135 },
      wrist: { axis: 'x', minDeg: -70, maxDeg: 70 },
      ankle: { axis: 'x', minDeg: -45, maxDeg: 45 },
    }),
    proportions: deepCopy(skel.proportions ?? { headRatio: 0.13, armRatio: 0.44, legRatio: 0.53, torsoRatio: 0.30 }),
    ikChains: deepCopy(skel.ikChains ?? {}),
    clips: deepCopy(skel.clips ?? ['Idle', 'Walk', 'Run', 'Attack', 'Jump', 'Hurt', 'Death']),
  };
}

// --- Tien ich noi bo (khong export) ----------------------------------------

function okResult(skeleton, extra = {}) {
  return { ok: true, skeleton, errors: [], ...extra };
}
function failResult(input, message) {
  let copy = null;
  try { copy = normalizeSkeleton(input).skeleton; } catch { copy = null; }
  return { ok: false, skeleton: copy, errors: [message] };
}
function boneMap(skel) {
  return new Map(skel.bones.map((b) => [b.name, b]));
}
function childrenOf(skel, name) {
  return skel.bones.filter((b) => b.parent === name);
}
function subtreeNames(skel, name) {
  const out = [];
  const walk = (n) => {
    for (const c of childrenOf(skel, n)) { out.push(c.name); walk(c.name); }
  };
  walk(name);
  return out;
}
function uniqueName(skel, base) {
  const names = new Set(skel.bones.map((b) => b.name));
  if (!names.has(base)) return base;
  let i = 2;
  while (names.has(`${base}_${i}`)) i++;
  return `${base}_${i}`;
}
function mirrorName(name) {
  if (name.endsWith('_L')) return name.slice(0, -2) + '_R';
  if (name.endsWith('_R')) return name.slice(0, -2) + '_L';
  return null;
}
function sideOf(name) {
  if (name.endsWith('_L')) return 'L';
  if (name.endsWith('_R')) return 'R';
  return 'C';
}
/** Huong xuong: toi con dau tien; neu khong co con thi tu cha toi xuong; mac dinh +Y. */
function boneDirection(skel, bone) {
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
function boneTail(skel, bone) {
  return vAdd(bone.pos, vScale(boneDirection(skel, bone), bone.lengthM));
}
/** Dich xuong + toan bo cay con theo delta (bao gom ca xuong goc). */
function shiftSubtree(skel, name, delta) {
  const names = new Set([name, ...subtreeNames(skel, name)]);
  for (const b of skel.bones) {
    if (names.has(b.name)) b.pos = vAdd(b.pos, delta);
  }
}
function requireBone(skel, name, fn) {
  const b = boneMap(skel).get(name);
  if (!b) throw new Error(`${fn}: không có xương '${name}'`);
  return b;
}
function checkNewName(skel, name, fn) {
  if (typeof name !== 'string' || name === '') throw new Error(`${fn}: name phải là chuỗi không rỗng`);
  if (boneMap(skel).has(name)) throw new Error(`${fn}: tên xương đã tồn tại: ${name}`);
}
// --- Tao xuong ------------------------------------------------------------

/**
 * createBone(skeleton, spec) — them 1 xuong.
 * spec: {name (bat buoc), parent=null, pos?, rollDeg=0, lengthM=0.1,
 *   role?, side?, hingeAxis?, minDeg?, maxDeg?, connected?, metadata?,
 *   color?, visible?, inheritRotation?, inheritScale?, locked?}
 * pos mac dinh: tail cua parent (neu co parent), khong thi [0,0,0].
 */
export function createBone(skeleton, spec = {}) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    if (!spec || typeof spec !== 'object') throw new Error('createBone: spec phải là object');
    checkNewName(skel, spec.name, 'createBone');
    const parent = spec.parent ?? null;
    if (parent !== null && !boneMap(skel).has(parent)) {
      throw new Error(`createBone: parent không tồn tại: ${parent}`);
    }
    let pos = spec.pos;
    if (pos !== undefined && !isVec3(pos)) throw new Error('createBone: pos phải là [x, y, z] hữu hạn');
    if (pos === undefined) {
      if (parent !== null) pos = boneTail(skel, boneMap(skel).get(parent));
      else pos = [0, 0, 0];
    }
    const lengthM = spec.lengthM === undefined ? 0.1 : spec.lengthM;
    if (!isNum(lengthM) || lengthM <= 0) throw new Error(`createBone: lengthM phải > 0, nhận được ${String(lengthM)}`);
    const role = spec.role ?? 'bone';
    if (!BONE_ROLES[role]) throw new Error(`createBone: role không hợp lệ: ${role}`);
    const bone = {
      name: spec.name,
      parent,
      pos: [...pos],
      rollDeg: isNum(spec.rollDeg) ? spec.rollDeg : 0,
      lengthM,
      side: spec.side ?? sideOf(spec.name),
      hingeAxis: spec.hingeAxis ?? null,
      minDeg: isNum(spec.minDeg) ? spec.minDeg : -120,
      maxDeg: isNum(spec.maxDeg) ? spec.maxDeg : 120,
      role,
      connected: !!spec.connected,
      inheritRotation: spec.inheritRotation !== false,
      inheritScale: spec.inheritScale !== false,
    };
    if (spec.color !== undefined) bone.color = spec.color;
    if (spec.visible !== undefined) bone.visible = !!spec.visible;
    if (spec.locked !== undefined) bone.locked = deepCopy(spec.locked);
    if (spec.metadata !== undefined) bone.metadata = deepCopy(spec.metadata);
    skel.bones.push(bone);
    return okResult(skel, { created: spec.name });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/**
 * createChildBone(skeleton, parentName, spec) — them xuong con.
 * pos mac dinh: tail cua parent; neu spec co pos thi dung pos do.
 */
export function createChildBone(skeleton, parentName, spec = {}) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const parent = requireBone(skel, parentName, 'createChildBone');
    return createBone(skel, { ...spec, parent: parentName, pos: spec.pos ?? boneTail(skel, parent) });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/**
 * createParentBone(skeleton, childName, spec) — chen xuong moi PHIA TREN
 * xuong child: xuong moi nhan parent cu cua child, child doi parent ve xuong moi.
 * pos mac dinh: trung head cua child; lengthM mac dinh 0.1.
 */
export function createParentBone(skeleton, childName, spec = {}) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const child = requireBone(skel, childName, 'createParentBone');
    if (!spec.name) throw new Error('createParentBone: spec.name bắt buộc');
    checkNewName(skel, spec.name, 'createParentBone');
    const created = createBone(skel, {
      ...spec,
      parent: child.parent,
      pos: spec.pos ?? [...child.pos],
    });
    if (!created.ok) return created;
    const out = created.skeleton;
    boneMap(out).get(childName).parent = spec.name;
    return okResult(out, { created: spec.name });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/**
 * insertBone(skeleton, parentName, childName, spec, t=0.5) — chen xuong moi
 * GIUA parent va child (child.parent phai == parentName). Xuong moi o ti le t
 * tren doan parent->child; lengthM cua parent rut ve doan parent->xuong moi,
 * lengthM xuong moi = doan xuong moi->child (tru khi spec.lengthM cho san).
 */
export function insertBone(skeleton, parentName, childName, spec = {}, t = 0.5) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const parent = requireBone(skel, parentName, 'insertBone');
    const child = requireBone(skel, childName, 'insertBone');
    if (child.parent !== parentName) {
      throw new Error(`insertBone: '${childName}' không phải con trực tiếp của '${parentName}'`);
    }
    if (!isNum(t) || t <= 0 || t >= 1) throw new Error(`insertBone: t phải trong (0,1), nhận được ${String(t)}`);
    if (!spec.name) throw new Error('insertBone: spec.name bắt buộc');
    checkNewName(skel, spec.name, 'insertBone');
    const mid = vLerp(parent.pos, child.pos, t);
    const dParent = vDist(parent.pos, mid);
    const dChild = vDist(mid, child.pos);
    if (dParent < 1e-9 || dChild < 1e-9) throw new Error('insertBone: parent và child quá gần nhau, không chen được');
    const created = createBone(skel, {
      ...spec,
      parent: parentName,
      pos: spec.pos ?? mid,
      lengthM: spec.lengthM ?? dChild,
    });
    if (!created.ok) return created;
    const out = created.skeleton;
    const outParent = boneMap(out).get(parentName);
    if (spec.lengthM === undefined) outParent.lengthM = dParent;
    boneMap(out).get(childName).parent = spec.name;
    return okResult(out, { created: spec.name });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/**
 * duplicateBone(skeleton, name, opts={includeSubtree:true, newName?, offset?})
 * Nhan ban xuong (+ toan bo cay con neu includeSubtree). Ban sao la anh em
 * (cung parent voi xuong goc); ten moi mac dinh `${name}_copy` (+ so neu trung).
 * offset [x,y,z] dich vi tri tat ca ban sao (mac dinh [0,0,0]).
 */
export function duplicateBone(skeleton, name, opts = {}) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const src = requireBone(skel, name, 'duplicateBone');
    const includeSubtree = opts.includeSubtree !== false;
    const offset = opts.offset ?? [0, 0, 0];
    if (!isVec3(offset)) throw new Error('duplicateBone: offset phải là [x, y, z] hữu hạn');
    if (opts.newName !== undefined) {
      if (typeof opts.newName !== 'string' || opts.newName === '') {
        throw new Error('duplicateBone: newName phải là chuỗi không rỗng');
      }
      if (boneMap(skel).has(opts.newName)) throw new Error(`duplicateBone: tên mới đã tồn tại: ${opts.newName}`);
    }
    const oldNames = [name, ...(includeSubtree ? subtreeNames(skel, name) : [])];
    const taken = new Set(skel.bones.map((b) => b.name));
    const nameMap = new Map();
    for (const old of oldNames) {
      const base = old === name ? (opts.newName ?? `${old}_copy`) : `${old}_copy`;
      let candidate = base;
      let i = 2;
      while (taken.has(candidate)) candidate = `${base}_${i++}`;
      taken.add(candidate);
      nameMap.set(old, candidate);
    }
    const copies = [];
    for (const old of oldNames) {
      const orig = boneMap(skel).get(old);
      const copy = deepCopy(orig);
      copy.name = nameMap.get(old);
      copy.parent = old === name ? orig.parent : nameMap.get(orig.parent);
      copy.pos = vAdd(orig.pos, offset);
      copies.push(copy);
    }
    skel.bones.push(...copies);
    return okResult(skel, { created: copies.map((c) => c.name), nameMap: Object.fromEntries(nameMap) });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/**
 * duplicateSkeleton(skeleton, newId?) — nhan ban TOAN BO skeleton (deep copy).
 * newId (neu co) doi skeleton.id.
 */
export function duplicateSkeleton(skeleton, newId) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    if (newId !== undefined) {
      if (typeof newId !== 'string' || newId === '') throw new Error('duplicateSkeleton: newId phải là chuỗi không rỗng');
      skel.id = newId;
    }
    return okResult(skel);
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/**
 * deleteBone(skeleton, name, opts={reparentChildren:true})
 * reparentChildren=true: con cua xuong bi xoa duoc gan len parent cua no.
 * false: xoa ca cay con.
 */
export function deleteBone(skeleton, name, opts = {}) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const target = requireBone(skel, name, 'deleteBone');
    const reparent = opts.reparentChildren !== false;
    const removed = [name];
    if (reparent) {
      for (const c of childrenOf(skel, name)) c.parent = target.parent;
    } else {
      removed.push(...subtreeNames(skel, name));
    }
    const gone = new Set(removed);
    skel.bones = skel.bones.filter((b) => !gone.has(b.name));
    return okResult(skel, { removed });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/**
 * renameBone(skeleton, oldName, newName) — doi ten 1 xuong + moi parent ref
 * va ikChains ref tro toi no. Loi neu newName da ton tai.
 */
export function renameBone(skeleton, oldName, newName) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    requireBone(skel, oldName, 'renameBone');
    if (typeof newName !== 'string' || newName === '') throw new Error('renameBone: newName phải là chuỗi không rỗng');
    if (newName !== oldName && boneMap(skel).has(newName)) {
      throw new Error(`renameBone: tên xương đã tồn tại: ${newName}`);
    }
    if (newName === oldName) return okResult(skel, { renamed: { from: oldName, to: newName } });
    for (const b of skel.bones) {
      if (b.name === oldName) b.name = newName;
      if (b.parent === oldName) b.parent = newName;
    }
    if (skel.ikChains) {
      for (const c of Object.values(skel.ikChains)) {
        for (const k of ['root', 'mid', 'end', 'effector']) if (c[k] === oldName) c[k] = newName;
      }
    }
    return okResult(skel, { renamed: { from: oldName, to: newName } });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/**
 * renameBones(skeleton, renames) — doi ten HANG LOAT.
 * renames: {oldName: newName} hoac [[oldName, newName], ...] hoac
 * [{from, to}, ...]. Dung ten tam de hoan doi (A->B, B->A) van dung.
 * Loi neu old thieu, new trung nhau, hoac new trung xuong khong doi ten.
 */
export function renameBones(skeleton, renames) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const pairs = [];
    if (Array.isArray(renames)) {
      for (const r of renames) {
        if (Array.isArray(r)) pairs.push([r[0], r[1]]);
        else if (r && typeof r === 'object') pairs.push([r.from, r.to]);
        else throw new Error('renameBones: mỗi mục phải là [old, new] hoặc {from, to}');
      }
    } else if (renames && typeof renames === 'object') {
      for (const [from, to] of Object.entries(renames)) pairs.push([from, to]);
    } else {
      throw new Error('renameBones: renames phải là object hoặc mảng');
    }
    const names = new Set(skel.bones.map((b) => b.name));
    const newNames = new Set();
    for (const [from, to] of pairs) {
      if (!names.has(from)) throw new Error(`renameBones: không có xương '${from}'`);
      if (typeof to !== 'string' || to === '') throw new Error(`renameBones: tên mới của '${from}' không hợp lệ`);
      if (newNames.has(to)) throw new Error(`renameBones: tên mới trùng nhau: ${to}`);
      newNames.add(to);
    }
    const renamedSet = new Set(pairs.map(([f]) => f));
    for (const to of newNames) {
      if (names.has(to) && !renamedSet.has(to)) throw new Error(`renameBones: tên mới đã tồn tại: ${to}`);
    }
    const tmp = new Map();
    pairs.forEach(([from], i) => tmp.set(from, `__tmp_rename_${i}__`));
    const applyName = (oldN, newN) => {
      for (const b of skel.bones) {
        if (b.name === oldN) b.name = newN;
        if (b.parent === oldN) b.parent = newN;
      }
      if (skel.ikChains) {
        for (const c of Object.values(skel.ikChains)) {
          for (const k of ['root', 'mid', 'end', 'effector']) if (c[k] === oldN) c[k] = newN;
        }
      }
    };
    for (const [from, t] of tmp) applyName(from, t);
    for (const [from, to] of pairs) applyName(tmp.get(from), to);
    return okResult(skel, { renamed: pairs.map(([from, to]) => ({ from, to })) });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/**
 * mirrorBone(skeleton, name, opts={mirrorSubtree:true, replace:false})
 * Tao ban sao guong qua mat phang YZ: doi _L<->_R, dao dau x cua pos
 * (roll giu nguyen — roll la xoay quanh truc doc xuong, guong khong doi
 * roll). Loi neu xuong khong co hau to _L/_R, hoac ban doi xuong da ton
 * tai (tru khi replace=true).
 */
export function mirrorBone(skeleton, name, opts = {}) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    requireBone(skel, name, 'mirrorBone');
    const mirrorSubtree = opts.mirrorSubtree !== false;
    const oldNames = [name, ...(mirrorSubtree ? subtreeNames(skel, name) : [])];
    const nameMap = new Map();
    for (const old of oldNames) {
      const m = mirrorName(old);
      if (!m) throw new Error(`mirrorBone: xương '${old}' không có hậu tố _L/_R nên không gương được`);
      nameMap.set(old, m);
    }
    const existing = [...nameMap.values()].filter((n) => boneMap(skel).has(n));
    if (existing.length > 0 && !opts.replace) {
      throw new Error(`mirrorBone: xương đối xứng đã tồn tại: ${existing.join(', ')} (dùng replace=true để ghi đè)`);
    }
    if (opts.replace) {
      for (const n of existing) {
        const gone = boneMap(skel).get(n);
        for (const c of childrenOf(skel, n)) c.parent = gone.parent;
        skel.bones = skel.bones.filter((b) => b.name !== n);
      }
    }
    const copies = [];
    for (const old of oldNames) {
      const orig = boneMap(skel).get(old);
      const copy = deepCopy(orig);
      copy.name = nameMap.get(old);
      copy.parent = old === name ? orig.parent : nameMap.get(orig.parent);
      copy.pos = [-orig.pos[0], orig.pos[1], orig.pos[2]];
      copy.side = sideOf(copy.name);
      copies.push(copy);
    }
    skel.bones.push(...copies);
    return okResult(skel, { created: copies.map((c) => c.name), nameMap: Object.fromEntries(nameMap) });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/**
 * mirrorSkeleton(skeleton) — guong TOAN BO skeleton: moi _L<->_R, dao dau x.
 * Xuong khong co hau to giu ten, chi dao x. Guong 2 lan tra ve skeleton goc.
 */
export function mirrorSkeleton(skeleton) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const tmp = new Map();
    skel.bones.forEach((b, i) => tmp.set(b.name, `__tmp_mirror_${i}__`));
    const renameTo = (oldN, newN) => {
      for (const b of skel.bones) {
        if (b.name === oldN) b.name = newN;
        if (b.parent === oldN) b.parent = newN;
      }
    };
    for (const b of [...skel.bones]) renameTo(b.name, tmp.get(b.name));
    for (const b of [...skel.bones]) {
      const origName = [...tmp.entries()].find(([, t]) => t === b.name)?.[0] ?? b.name;
      const m = mirrorName(origName);
      renameTo(b.name, m ?? origName);
    }
    for (const b of skel.bones) {
      b.pos = [-b.pos[0], b.pos[1], b.pos[2]];
      b.side = sideOf(b.name);
    }
    return okResult(skel);
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

// --- Noi / tach / gop / chia ------------------------------------------------

/**
 * connectBone(skeleton, name) — noi xuong vao parent: dat head xuong ve
 * dung tail cua parent (head nam tren truc parent, cach parent lengthM),
 * dat connected=true, dich toan bo cay con theo.
 * Loi neu khong co parent, hoac head trung head parent (khong co huong).
 */
export function connectBone(skeleton, name) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const bone = requireBone(skel, name, 'connectBone');
    if (!bone.parent) throw new Error(`connectBone: xương '${name}' không có parent để nối`);
    const parent = requireBone(skel, bone.parent, 'connectBone');
    const dir = vNorm(vSub(bone.pos, parent.pos));
    if (!dir) throw new Error(`connectBone: head của '${name}' trùng head parent — không xác định được hướng`);
    const target = vAdd(parent.pos, vScale(dir, parent.lengthM));
    const delta = vSub(target, bone.pos);
    shiftSubtree(skel, name, delta);
    boneMap(skel).get(name).connected = true;
    return okResult(skel, { connected: name });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/** disconnectBone(skeleton, name) — go co connected (giu nguyen vi tri). */
export function disconnectBone(skeleton, name) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const bone = requireBone(skel, name, 'disconnectBone');
    bone.connected = false;
    return okResult(skel, { disconnected: name });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/**
 * separateBone(skeleton, name) — tach xuong (+ cay con) ra skeleton rieng.
 * Tra {ok, skeleton (da mat nhanh do), separated (skeleton moi, root parent=null), errors}.
 */
export function separateBone(skeleton, name) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    requireBone(skel, name, 'separateBone');
    const keep = new Set([name, ...subtreeNames(skel, name)]);
    const separatedBones = skel.bones.filter((b) => keep.has(b.name)).map((b) => {
      const c = deepCopy(b);
      if (c.name === name) c.parent = null;
      return c;
    });
    skel.bones = skel.bones.filter((b) => !keep.has(b.name));
    const separated = { bones: separatedBones };
    if (skel.id) separated.id = `${skel.id}-${name}`;
    return okResult(skel, { separated });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/**
 * mergeBone(skeleton, nameA, nameB) — gop 2 xuong co quan he cha-con truc tiep
 * thanh 1: giu xuong cha (pos/ten/roll), lengthM = tong 2 doan, con cua xuong
 * con duoc gan len xuong cha, xuong con bi xoa.
 */
export function mergeBone(skeleton, nameA, nameB) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const a = requireBone(skel, nameA, 'mergeBone');
    const b = requireBone(skel, nameB, 'mergeBone');
    let parentBone;
    let childBone;
    if (b.parent === nameA) { parentBone = a; childBone = b; }
    else if (a.parent === nameB) { parentBone = b; childBone = a; }
    else throw new Error(`mergeBone: '${nameA}' và '${nameB}' phải có quan hệ cha-con trực tiếp`);
    for (const c of childrenOf(skel, childBone.name)) c.parent = parentBone.name;
    parentBone.lengthM = parentBone.lengthM + childBone.lengthM;
    skel.bones = skel.bones.filter((x) => x.name !== childBone.name);
    return okResult(skel, { merged: parentBone.name, removed: childBone.name });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/**
 * splitBone(skeleton, name, t=0.5) — chia 1 xuong thanh 2 tai ti le t
 * (tinh tu head). Phan dau giu ten/pos, lengthM *= t; phan sau ten moi
 * `${name}_2` (duy nhat), head tai diem chia, lengthM con lai, parent la
 * phan dau, con cua xuong goc duoc gan sang phan sau, connected=true.
 */
export function splitBone(skeleton, name, t = 0.5) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const bone = requireBone(skel, name, 'splitBone');
    if (!isNum(t) || t <= 0 || t >= 1) throw new Error(`splitBone: t phải trong (0,1), nhận được ${String(t)}`);
    const dir = boneDirection(skel, bone);
    const oldLen = bone.lengthM;
    if (oldLen <= 0) throw new Error(`splitBone: xương '${name}' có lengthM <= 0`);
    const splitPos = vAdd(bone.pos, vScale(dir, oldLen * t));
    const newName = uniqueName(skel, `${name}_2`);
    const second = deepCopy(bone);
    second.name = newName;
    second.parent = name;
    second.pos = splitPos;
    second.lengthM = oldLen * (1 - t);
    second.connected = true;
    bone.lengthM = oldLen * t;
    for (const c of childrenOf(skel, name)) c.parent = newName;
    skel.bones.push(second);
    return okResult(skel, { created: [newName], splitAt: splitPos });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/**
 * extendBone(skeleton, name, deltaM) — keo dai (deltaM>0) hoac rut ngan
 * (deltaM<0) xuong; cac cay con truc tiep dich theo huong xuong de tail
 * van noi. lengthM moi phai > 0.
 */
export function extendBone(skeleton, name, deltaM) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const bone = requireBone(skel, name, 'extendBone');
    if (!isNum(deltaM)) throw new Error('extendBone: deltaM phải là số');
    const newLen = bone.lengthM + deltaM;
    if (newLen <= 0) throw new Error(`extendBone: lengthM mới phải > 0 (được ${newLen})`);
    const dir = boneDirection(skel, bone);
    const shift = vScale(dir, deltaM);
    for (const c of childrenOf(skel, name)) shiftSubtree(skel, c.name, shift);
    bone.lengthM = newLen;
    return okResult(skel, { newLengthM: newLen });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/**
 * extrudeBone(skeleton, name, spec) — de xuong moi tu TAIL cua xuong name
 * (nhu Extrude trong Blender): head = tail xuong goc, huong mac dinh =
 * huong xuong goc, lengthM mac dinh 0.1, ten mac dinh `${name}_ext`.
 */
export function extrudeBone(skeleton, name, spec = {}) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const bone = requireBone(skel, name, 'extrudeBone');
    const tail = boneTail(skel, bone);
    const dir = spec.direction ?? boneDirection(skel, bone);
    if (!isVec3(dir) || vLen(dir) < 1e-12) throw new Error('extrudeBone: direction phải là [x, y, z] khác 0');
    const created = createBone(skel, {
      ...spec,
      name: spec.name ?? uniqueName(skel, `${name}_ext`),
      parent: name,
      pos: spec.pos ?? tail,
      rollDeg: spec.rollDeg ?? bone.rollDeg,
    });
    if (!created.ok) return created;
    return okResult(created.skeleton, { created: created.created, direction: vNorm(dir) });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/**
 * subdivideBone(skeleton, name, segments=2) — chia xuong thanh N doan bang nhau
 * (N >= 2, so nguyen). Doan dau giu ten goc, cac doan sau `${name}_2.._${name}_N`
 * (duy nhat hoa neu trung), noi thanh chuoi connected=true, con cua xuong
 * goc duoc gan sang doan cuoi.
 */
export function subdivideBone(skeleton, name, segments = 2) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const bone = requireBone(skel, name, 'subdivideBone');
    if (!Number.isInteger(segments) || segments < 2) {
      throw new Error(`subdivideBone: segments phải là số nguyên >= 2, nhận được ${String(segments)}`);
    }
    const oldLen = bone.lengthM;
    if (oldLen <= 0) throw new Error(`subdivideBone: xương '${name}' có lengthM <= 0`);
    const dir = boneDirection(skel, bone);
    const segLen = oldLen / segments;
    const created = [];
    let prevName = name;
    bone.lengthM = segLen;
    for (let i = 2; i <= segments; i++) {
      const partName = uniqueName(skel, `${name}_${i}`);
      const part = deepCopy(bone);
      part.name = partName;
      part.parent = prevName;
      part.pos = vAdd(bone.pos, vScale(dir, segLen * (i - 1)));
      part.lengthM = segLen;
      part.connected = true;
      skel.bones.push(part);
      created.push(partName);
      prevName = partName;
    }
    for (const c of childrenOf(skel, name)) {
      if (!created.includes(c.name)) c.parent = prevName;
    }
    return okResult(skel, { created });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

// --- Chuoi / doan / xuong theo role -----------------------------------------

/**
 * addBoneChain(skeleton, opts) — tao chuoi N xuong thang hang.
 * opts: {namePrefix (bat buoc), count>=1, segmentLength=0.1, startPos?,
 *   parent=null, direction=[0,1,0], rollDeg=0, role?}
 * startPos mac dinh: tail cua parent (neu co), khong thi [0,0,0].
 * Ten: `${namePrefix}_1.._N` (duy nhat hoa neu trung).
 */
export function addBoneChain(skeleton, opts = {}) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    if (!opts || typeof opts !== 'object') throw new Error('addBoneChain: opts phải là object');
    if (typeof opts.namePrefix !== 'string' || opts.namePrefix === '') {
      throw new Error('addBoneChain: namePrefix bắt buộc');
    }
    const count = opts.count ?? 1;
    if (!Number.isInteger(count) || count < 1) throw new Error(`addBoneChain: count phải là số nguyên >= 1, nhận được ${String(count)}`);
    const segLen = opts.segmentLength ?? 0.1;
    if (!isNum(segLen) || segLen <= 0) throw new Error(`addBoneChain: segmentLength phải > 0, nhận được ${String(segLen)}`);
    const dir = vNorm(opts.direction ?? [0, 1, 0]);
    if (!dir) throw new Error('addBoneChain: direction phải là [x, y, z] khác 0');
    const parent = opts.parent ?? null;
    let start = opts.startPos;
    if (start !== undefined && !isVec3(start)) throw new Error('addBoneChain: startPos phải là [x, y, z] hữu hạn');
    if (start === undefined) {
      start = parent !== null ? boneTail(skel, requireBone(skel, parent, 'addBoneChain')) : [0, 0, 0];
    }
    const created = [];
    let prevParent = parent;
    for (let i = 0; i < count; i++) {
      const boneName = uniqueName(skel, `${opts.namePrefix}_${i + 1}`);
      const bone = {
        name: boneName,
        parent: prevParent,
        pos: vAdd(start, vScale(dir, segLen * i)),
        rollDeg: isNum(opts.rollDeg) ? opts.rollDeg : 0,
        lengthM: segLen,
        side: opts.side ?? sideOf(boneName),
        hingeAxis: opts.hingeAxis ?? null,
        minDeg: isNum(opts.minDeg) ? opts.minDeg : -120,
        maxDeg: isNum(opts.maxDeg) ? opts.maxDeg : 120,
        role: opts.role ?? 'bone',
        connected: i > 0,
        inheritRotation: true,
        inheritScale: true,
      };
      skel.bones.push(bone);
      created.push(boneName);
      prevParent = boneName;
    }
    return okResult(skel, { created });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/**
 * addBoneSegment(skeleton, parentName, spec) — them 1 doan xuong tai tail cua
 * parent (nhu createChildBone nhung head LUON o tail parent tru khi spec.pos
 * cho san; direction mac dinh = huong parent).
 */
export function addBoneSegment(skeleton, parentName, spec = {}) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const parent = requireBone(skel, parentName, 'addBoneSegment');
    const created = createBone(skel, {
      ...spec,
      parent: parentName,
      pos: spec.pos ?? boneTail(skel, parent),
    });
    return created.ok ? okResult(created.skeleton, { created: created.created }) : created;
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/**
 * addRoleBone(skeleton, role, spec) — them xuong kem role + metadata.
 * role phai co trong BONE_ROLES. spec giong createBone (+ metadata).
 */
export function addRoleBone(skeleton, role, spec = {}) {
  try {
    if (!BONE_ROLES[role]) throw new Error(`addRoleBone: role không hợp lệ: ${role}`);
    const roleInfo = BONE_ROLES[role];
    const merged = {
      ...spec,
      role,
      metadata: { role, color: roleInfo.color, ...(spec.metadata ?? {}) },
    };
    if (merged.color === undefined) merged.color = roleInfo.color;
    return createBone(skeleton, merged);
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

export function addHelperBone(skeleton, spec = {}) { return addRoleBone(skeleton, 'helper', spec); }
export function addDeformBone(skeleton, spec = {}) { return addRoleBone(skeleton, 'deform', spec); }
export function addControlBone(skeleton, spec = {}) { return addRoleBone(skeleton, 'control', spec); }
export function addMechanismBone(skeleton, spec = {}) { return addRoleBone(skeleton, 'mechanism', spec); }

/**
 * addMasterBone(skeleton, spec) — xuong master: parent=null, ten mac dinh
 * 'master', pos mac dinh [0,0,0].
 */
export function addMasterBone(skeleton, spec = {}) {
  return addRoleBone(skeleton, 'master', { name: 'master', parent: null, pos: [0, 0, 0], lengthM: 0.1, ...spec, parent: null });
}

/**
 * addRootBone(skeleton, spec) — xuong root: parent=null, ten mac dinh 'root',
 * pos mac dinh [0,0,0].
 */
export function addRootBone(skeleton, spec = {}) {
  return addRoleBone(skeleton, 'root', { name: 'root', parent: null, pos: [0, 0, 0], lengthM: 0.1, ...spec, parent: null });
}

/**
 * addEndBone(skeleton, spec) — xuong cuoi chuoi: parent bat buoc (spec.parent),
 * ten mac dinh `${parent}_end`, head o tail parent, lengthM mac dinh 0.05.
 */
export function addEndBone(skeleton, spec = {}) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    if (!spec.parent) throw new Error('addEndBone: spec.parent bắt buộc');
    const parent = requireBone(skel, spec.parent, 'addEndBone');
    return addRoleBone(skel, 'end', {
      name: `${spec.parent}_end`,
      parent: spec.parent,
      pos: boneTail(skel, parent),
      lengthM: 0.05,
      ...spec,
    });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

// --- Set thuoc tinh xuong ---------------------------------------------------

/**
 * setBoneLength(skeleton, name, newLength, opts={shiftSubtree:true})
 * Doi lengthM; neu shiftSubtree thi dich cac cay con truc tiep theo huong
 * xuong de tail van noi (giong 11-fk-edit.setBoneLength tren pose map).
 */
export function setBoneLength(skeleton, name, newLength, opts = {}) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const bone = requireBone(skel, name, 'setBoneLength');
    if (!isNum(newLength) || newLength <= 0) {
      throw new Error(`setBoneLength: newLength phải > 0, nhận được ${String(newLength)}`);
    }
    const delta = newLength - bone.lengthM;
    if (opts.shiftSubtree !== false && Math.abs(delta) > 1e-12) {
      const shift = vScale(boneDirection(skel, bone), delta);
      for (const c of childrenOf(skel, name)) shiftSubtree(skel, c.name, shift);
    }
    bone.lengthM = newLength;
    return okResult(skel, { newLengthM: newLength });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/**
 * setBoneHead(skeleton, name, newPos, opts={moveSubtree:true})
 * Doi vi tri head; neu moveSubtree thi dich ca cay con theo cung delta
 * (giu nguyen tu the tuong doi phia duoi). lengthM khong doi.
 */
export function setBoneHead(skeleton, name, newPos, opts = {}) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const bone = requireBone(skel, name, 'setBoneHead');
    if (!isVec3(newPos)) throw new Error('setBoneHead: newPos phải là [x, y, z] hữu hạn');
    const delta = vSub(newPos, bone.pos);
    bone.pos = [...newPos];
    if (opts.moveSubtree !== false) {
      for (const c of childrenOf(skel, name)) shiftSubtree(skel, c.name, delta);
    }
    return okResult(skel, { newHead: [...newPos] });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/**
 * setBoneTail(skeleton, name, newTailPos)
 * Doi vi tri tail: lengthM moi = |newTail - head| (phai > 0); dich cac cay
 * con truc tiep theo delta tail (giu noi o tail moi).
 */
export function setBoneTail(skeleton, name, newTailPos) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const bone = requireBone(skel, name, 'setBoneTail');
    if (!isVec3(newTailPos)) throw new Error('setBoneTail: newTailPos phải là [x, y, z] hữu hạn');
    const newLen = vDist(bone.pos, newTailPos);
    if (newLen <= 1e-9) throw new Error('setBoneTail: tail mới trùng head — lengthM sẽ bằng 0');
    const oldTail = boneTail(skel, bone);
    const delta = vSub(newTailPos, oldTail);
    bone.lengthM = newLen;
    for (const c of childrenOf(skel, name)) shiftSubtree(skel, c.name, delta);
    return okResult(skel, { newLengthM: newLen, newTail: [...newTailPos] });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/** setBoneRoll(skeleton, name, rollDeg) — dat roll (do, wrap ve (-180,180]). */
export function setBoneRoll(skeleton, name, rollDeg) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const bone = requireBone(skel, name, 'setBoneRoll');
    if (!isNum(rollDeg)) throw new Error('setBoneRoll: rollDeg phải là số');
    bone.rollDeg = wrapDeg(rollDeg);
    return okResult(skel, { rollDeg: bone.rollDeg });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/**
 * setBoneOrientation(skeleton, name, direction) — tinh roll tu huong xuong.
 * Quy uoc: rollDeg = atan2(dir.x, dir.y) (do) — goc cua huong trong mat
 * phang truoc XY do tu +Y. Chi dat roll, KHONG doi vi tri/length.
 */
export function setBoneOrientation(skeleton, name, direction) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    requireBone(skel, name, 'setBoneOrientation');
    if (!isVec3(direction) || vLen(direction) < 1e-12) {
      throw new Error('setBoneOrientation: direction phải là [x, y, z] khác 0');
    }
    const rollDeg = wrapDeg((Math.atan2(direction[0], direction[1]) * 180) / Math.PI);
    const bone = boneMap(skel).get(name);
    bone.rollDeg = rollDeg;
    return okResult(skel, { rollDeg });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/** setBoneInheritRotation(skeleton, name, value=true) — co inheritRotation. */
export function setBoneInheritRotation(skeleton, name, value = true) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const bone = requireBone(skel, name, 'setBoneInheritRotation');
    bone.inheritRotation = !!value;
    return okResult(skel, { inheritRotation: bone.inheritRotation });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/** setBoneInheritScale(skeleton, name, value=true) — co inheritScale. */
export function setBoneInheritScale(skeleton, name, value = true) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const bone = requireBone(skel, name, 'setBoneInheritScale');
    bone.inheritScale = !!value;
    return okResult(skel, { inheritScale: bone.inheritScale });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

function normalizeLockAxis(v, label) {
  if (v === true || v === 'all') return [true, true, true];
  if (v === false) return [false, false, false];
  if (typeof v === 'string' && ['x', 'y', 'z'].includes(v.toLowerCase())) {
    const i = { x: 0, y: 1, z: 2 }[v.toLowerCase()];
    return [i === 0, i === 1, i === 2];
  }
  if (Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'boolean')) return [...v];
  throw new Error(`lockBone: ${label} phải là true/false/'all'/'x'/'y'/'z'/[bool,bool,bool]`);
}

/**
 * lockBone(skeleton, name, locks) — khoa transform theo truc.
 * locks: {position?, rotation?, scale?} — moi muc true/'all'/'x'/'y'/'z'/
 * [bool,bool,bool]. Luu vao bone.locked (chi la co du lieu — engine/UI
 * phai tu ton trong co nay, module nay khong chan thao tac).
 */
export function lockBone(skeleton, name, locks = {}) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const bone = requireBone(skel, name, 'lockBone');
    if (!locks || typeof locks !== 'object') throw new Error('lockBone: locks phải là object');
    const locked = deepCopy(bone.locked ?? { position: [false, false, false], rotation: [false, false, false], scale: [false, false, false] });
    for (const key of ['position', 'rotation', 'scale']) {
      if (locks[key] !== undefined) locked[key] = normalizeLockAxis(locks[key], key);
    }
    bone.locked = locked;
    return okResult(skel, { locked: deepCopy(locked) });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/** unlockBone(skeleton, name) — go toan bo lock cua xuong. */
export function unlockBone(skeleton, name) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const bone = requireBone(skel, name, 'unlockBone');
    delete bone.locked;
    return okResult(skel, { unlocked: name });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/** setBoneVisible(skeleton, name, visible=true) — co visible (du lieu; renderer tu xu ly). */
export function setBoneVisible(skeleton, name, visible = true) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const bone = requireBone(skel, name, 'setBoneVisible');
    bone.visible = !!visible;
    return okResult(skel, { visible: bone.visible });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/** setBoneColor(skeleton, name, color) — mau nhom xuong (chuoi, vd '#e63946'). */
export function setBoneColor(skeleton, name, color) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const bone = requireBone(skel, name, 'setBoneColor');
    if (typeof color !== 'string' || color === '') throw new Error('setBoneColor: color phải là chuỗi không rỗng');
    bone.color = color;
    return okResult(skel, { color });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/** setBoneMetadata(skeleton, name, metadata) — gop metadata (shallow merge). */
export function setBoneMetadata(skeleton, name, metadata = {}) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const bone = requireBone(skel, name, 'setBoneMetadata');
    if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
      throw new Error('setBoneMetadata: metadata phải là object');
    }
    bone.metadata = { ...(bone.metadata ?? {}), ...deepCopy(metadata) };
    return okResult(skel, { metadata: deepCopy(bone.metadata) });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

/**
 * scaleSkeleton(skeleton, factor) — scale dong deu toan bo skeleton
 * (pos + lengthM). factor phai > 0.
 */
export function scaleSkeleton(skeleton, factor) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    if (!isNum(factor) || factor <= 0) throw new Error(`scaleSkeleton: factor phải > 0, nhận được ${String(factor)}`);
    for (const b of skel.bones) {
      b.pos = vScale(b.pos, factor);
      b.lengthM = b.lengthM * factor;
    }
    if (isNum(skel.heightM)) skel.heightM = skel.heightM * factor;
    return okResult(skel, { factor });
  } catch (e) {
    return failResult(skeleton, e.message);
  }
}

// --- Tim / chon / so sanh ----------------------------------------------------

/**
 * findBones(skeleton, query) => [bone, ...] (ban copy)
 * query: string (ten chua chuoi, khong phan biet hoa/thuong) | RegExp (test ten)
 *   | function(bone)=>boolean | object {field: value} (khop bang tuyet doi).
 */
export function findBones(skeleton, query) {
  const { skeleton: skel } = normalizeSkeleton(skeleton);
  let test;
  if (typeof query === 'string') {
    const q = query.toLowerCase();
    test = (b) => b.name.toLowerCase().includes(q);
  } else if (query instanceof RegExp) {
    test = (b) => query.test(b.name);
  } else if (typeof query === 'function') {
    test = query;
  } else if (query && typeof query === 'object') {
    test = (b) => Object.entries(query).every(([k, v]) => JSON.stringify(b[k]) === JSON.stringify(v));
  } else {
    throw new Error('findBones: query phải là string | RegExp | function | object');
  }
  return skel.bones.filter(test).map((b) => deepCopy(b));
}

/** selectChildren(skeleton, name, opts={recursive:false}) => [ten con...]. */
export function selectChildren(skeleton, name, opts = {}) {
  const { skeleton: skel } = normalizeSkeleton(skeleton);
  requireBone(skel, name, 'selectChildren');
  if (opts.recursive) return subtreeNames(skel, name);
  return childrenOf(skel, name).map((b) => b.name);
}

/** selectParents(skeleton, name) => [ten cha gan nhat ... root]. */
export function selectParents(skeleton, name) {
  const { skeleton: skel } = normalizeSkeleton(skeleton);
  let cur = requireBone(skel, name, 'selectParents');
  const out = [];
  const seen = new Set([name]);
  while (cur.parent) {
    if (seen.has(cur.parent)) break; // vong — dung lai, khong lap vo han
    seen.add(cur.parent);
    out.push(cur.parent);
    cur = boneMap(skel).get(cur.parent);
    if (!cur) break;
  }
  return out;
}

/**
 * selectConnectedBones(skeleton, name) => [ten xuong noi lien...]
 * Duyet qua canh connected=true: len cha (neu chinh xuong nay connected)
 * va xuong cac con co connected=true, de quy.
 */
export function selectConnectedBones(skeleton, name) {
  const { skeleton: skel } = normalizeSkeleton(skeleton);
  requireBone(skel, name, 'selectConnectedBones');
  const out = [];
  const seen = new Set([name]);
  const queue = [name];
  while (queue.length > 0) {
    const cur = queue.shift();
    const bone = boneMap(skel).get(cur);
    if (!bone) continue;
    const neighbors = [];
    if (bone.connected && bone.parent) neighbors.push(bone.parent);
    for (const c of childrenOf(skel, cur)) if (c.connected) neighbors.push(c.name);
    for (const n of neighbors) {
      if (!seen.has(n)) { seen.add(n); out.push(n); queue.push(n); }
    }
  }
  return out;
}

/** selectMirrorBones(skeleton, name) => [ten doi xung] (rong neu khong co). */
export function selectMirrorBones(skeleton, name) {
  const { skeleton: skel } = normalizeSkeleton(skeleton);
  requireBone(skel, name, 'selectMirrorBones');
  const m = mirrorName(name);
  if (!m) return [];
  return boneMap(skel).has(m) ? [m] : [];
}

/**
 * compareSkeletons(a, b) => {added, removed, changed, same}
 * added: ten chi co o b; removed: ten chi co o a; changed: [{name, field, a, b}]
 * (so parent/pos/rollDeg/lengthM/role/side/connected); same: ten giong het.
 */
export function compareSkeletons(a, b) {
  const sa = normalizeSkeleton(a).skeleton;
  const sb = normalizeSkeleton(b).skeleton;
  const ma = boneMap(sa);
  const mb = boneMap(sb);
  const fields = ['parent', 'pos', 'rollDeg', 'lengthM', 'role', 'side', 'connected'];
  const added = [];
  const removed = [];
  const changed = [];
  const same = [];
  for (const name of ma.keys()) {
    if (!mb.has(name)) { removed.push(name); continue; }
    const diffs = [];
    for (const f of fields) {
      if (JSON.stringify(ma.get(name)[f]) !== JSON.stringify(mb.get(name)[f])) {
        diffs.push({ name, field: f, a: deepCopy(ma.get(name)[f]), b: deepCopy(mb.get(name)[f]) });
      }
    }
    if (diffs.length === 0) same.push(name);
    else changed.push(...diffs);
  }
  for (const name of mb.keys()) if (!ma.has(name)) added.push(name);
  return { added, removed, changed, same };
}

// --- Validate -----------------------------------------------------------------

/**
 * validateSkeleton(skeleton, opts={connectedTolerance:1e-6}) => {ok, errors[]}
 * Kiem: trung ten, parent thieu, parent == chinh minh, vong parent,
 * lengthM <= 0, pos/rollDeg khong hop le, minDeg > maxDeg, thieu root
 * (khong co xuong nao parent=null), chuoi connected dut (head khong nam
 * o tail parent trong sai so cho phep).
 */
export function validateSkeleton(skeleton, opts = {}) {
  const errors = [];
  let skel;
  try {
    skel = normalizeSkeleton(skeleton).skeleton;
  } catch (e) {
    return { ok: false, errors: [e.message] };
  }
  if (!Array.isArray(skel.bones) || skel.bones.length === 0) {
    return { ok: false, errors: ['skeleton không có xương'] };
  }
  const tol = isNum(opts.connectedTolerance) ? opts.connectedTolerance : 1e-6;
  const names = new Set();
  for (const b of skel.bones) {
    if (names.has(b.name)) errors.push(`tên xương trùng: ${b.name}`);
    names.add(b.name);
    if (!isVec3(b.pos)) errors.push(`bone ${b.name}: pos phải là [x, y, z] hữu hạn`);
    if (!isNum(b.rollDeg)) errors.push(`bone ${b.name}: rollDeg phải là số hữu hạn`);
    if (!isNum(b.lengthM) || b.lengthM <= 0) errors.push(`bone ${b.name}: lengthM phải > 0, nhận được ${String(b.lengthM)}`);
    if (b.parent !== null && b.parent !== undefined && typeof b.parent !== 'string') {
      errors.push(`bone ${b.name}: parent phải là string hoặc null`);
    }
    if (b.parent === b.name) errors.push(`bone ${b.name}: parent là chính nó`);
    if (isNum(b.minDeg) && isNum(b.maxDeg) && b.minDeg > b.maxDeg) {
      errors.push(`bone ${b.name}: minDeg (${b.minDeg}) > maxDeg (${b.maxDeg})`);
    }
  }
  for (const b of skel.bones) {
    if (b.parent !== null && b.parent !== undefined && !names.has(b.parent)) {
      errors.push(`bone ${b.name}: parent thiếu trong skeleton: ${b.parent}`);
    }
  }
  if (!skel.bones.some((b) => b.parent === null || b.parent === undefined)) {
    errors.push('thiếu root: không có xương nào có parent=null');
  }
  // Vong parent: di theo chuoi parent, gap lai ten da thay la vong.
  const byName = boneMap(skel);
  for (const b of skel.bones) {
    const trail = [b.name];
    let cur = b.parent;
    while (cur && byName.has(cur)) {
      if (trail.includes(cur)) {
        errors.push(`vòng parent: ${[...trail, cur].join(' -> ')}`);
        break;
      }
      trail.push(cur);
      cur = byName.get(cur).parent;
    }
  }
  // Chuoi connected dut: head phai nam o tail parent (tren truc parent,
  // cach parent lengthM) trong sai so tol.
  for (const b of skel.bones) {
    if (!b.connected || !b.parent) continue;
    const p = byName.get(b.parent);
    if (!p) continue;
    const dir = vNorm(vSub(b.pos, p.pos));
    if (!dir) {
      errors.push(`bone ${b.name}: connected nhưng head trùng head parent — không xác định được tail`);
      continue;
    }
    const tail = vAdd(p.pos, vScale(dir, p.lengthM));
    const d = vDist(b.pos, tail);
    if (d > tol) errors.push(`chuỗi đứt: '${b.name}' (connected) cách tail parent '${p.name}' ${d.toFixed(4)} m (> ${tol} m)`);
  }
  return { ok: errors.length === 0, errors };
}

// --- Template xuong -----------------------------------------------------------

const DEFAULT_HINGE = Object.freeze({
  elbow: { axis: 'z', minDeg: 0, maxDeg: 145 },
  knee: { axis: 'x', minDeg: 0, maxDeg: 135 },
  wrist: { axis: 'x', minDeg: -70, maxDeg: 70 },
  ankle: { axis: 'x', minDeg: -45, maxDeg: 45 },
});
const STIFF_HINGE = Object.freeze({
  elbow: { axis: 'z', minDeg: 0, maxDeg: 90 },
  knee: { axis: 'x', minDeg: 0, maxDeg: 90 },
  wrist: { axis: 'x', minDeg: -45, maxDeg: 45 },
  ankle: { axis: 'x', minDeg: -30, maxDeg: 30 },
});
const WIDE_HINGE = Object.freeze({
  elbow: { axis: 'z', minDeg: 0, maxDeg: 160 },
  knee: { axis: 'x', minDeg: 0, maxDeg: 150 },
  wrist: { axis: 'x', minDeg: -90, maxDeg: 90 },
  ankle: { axis: 'x', minDeg: -60, maxDeg: 60 },
});
const TEMPLATE_CLIPS = Object.freeze(['Idle', 'Walk', 'Run', 'Attack', 'Jump', 'Hurt', 'Death']);

function hingeFor(p) {
  if (p.hingeStiff) return deepCopy(STIFF_HINGE);
  if (p.hingeWide) return deepCopy(WIDE_HINGE);
  return deepCopy(DEFAULT_HINGE);
}
function boneSpec(name, parent, pos, lengthM, extra = {}) {
  return {
    name, parent, pos: [...pos], rollDeg: 0, lengthM,
    side: sideOf(name),
    hingeAxis: extra.hingeAxis ?? null,
    minDeg: extra.minDeg ?? -120,
    maxDeg: extra.maxDeg ?? 120,
    role: extra.role ?? 'bone',
    connected: !!extra.connected,
    inheritRotation: true,
    inheritScale: true,
    ...(extra.metadata ? { metadata: deepCopy(extra.metadata) } : {}),
  };
}

/**
 * buildHumanoid(p) — skeleton humanoid tham so hoa (pos TUYET DOI, T-pose,
 * mat +Z, _L o -X theo profile 03-06).
 * p: {heightM, headRatio, legRatio, torsoRatio, armRatio, shoulderHalfW,
 *   hipHalfW, spineSegments, neckSegments, fingers, fingerSegments,
 *   twist, tailSegments, tailLength, wingSegments, wingLength, horn, jaw,
 *   ear, extraArms, toe, hingeStiff, hingeWide, hunch}
 */
function buildHumanoid(p) {
  const H = p.heightM ?? 1.8;
  const s = H / 1.8;
  const headRatio = p.headRatio ?? 0.13;
  const legRatio = p.legRatio ?? 0.51;
  const torsoRatio = p.torsoRatio ?? 0.29;
  const armRatio = p.armRatio ?? 0.42;
  const shoulderHalfW = p.shoulderHalfW ?? 0.23 * s;
  const hipHalfW = p.hipHalfW ?? 0.11 * s;
  const hinge = hingeFor(p);
  const hipY = H * legRatio;
  const torsoLen = H * torsoRatio;
  const shoulderY = hipY + torsoLen;
  const headH = H * headRatio;
  const neckLen = Math.max(0.02, H - shoulderY - headH);
  const hunch = p.hunch ?? 0;
  const spineN = Math.max(1, p.spineSegments ?? 1);
  const neckN = Math.max(1, p.neckSegments ?? 1);
  const bones = [];
  const add = (b) => bones.push(b);
  const byName = () => new Map(bones.map((b) => [b.name, b]));

  // Than: hips -> spine_1..n -> chest -> neck_1..m -> head.
  // lengthM moi doan than = khoang cach toi dau xuong ke tiep (tinh sau).
  add(boneSpec('hips', null, [0, hipY, 0], torsoLen * 0.3));
  const torsoSteps = spineN + 1; // spineN doan spine + 1 chest
  const step = torsoLen / torsoSteps;
  let prevName = 'hips';
  let prevY = hipY;
  for (let i = 0; i < spineN; i++) {
    const nm = i === 0 ? 'spine' : `spine_${i + 1}`;
    const y = hipY + step * (i + 0.5);
    add(boneSpec(nm, prevName, [0, y, hunch * 0.4], step));
    prevName = nm;
    prevY = y;
  }
  const chestY = hipY + step * (spineN + 0.5);
  add(boneSpec('chest', prevName, [0, chestY, hunch], shoulderY - chestY));
  prevName = 'chest';
  prevY = chestY;
  for (let i = 0; i < neckN; i++) {
    const nm = i === 0 ? 'neck' : `neck_${i + 1}`;
    const y = shoulderY + (neckLen / neckN) * (i + 0.5);
    add(boneSpec(nm, prevName, [0, y, hunch * 1.5], neckLen / neckN));
    prevName = nm;
    prevY = y;
  }
  add(boneSpec('head', prevName, [0, shoulderY + neckLen, hunch * 2], headH));
  if (p.jaw) {
    add(boneSpec('jaw', 'head', [0, shoulderY + neckLen - 0.06 * s, 0.14 * s + hunch * 2], 0.12 * s,
      { hingeAxis: 'x', minDeg: -40, maxDeg: 5 }));
  }
  if (p.ear) {
    for (const side of ['L', 'R']) {
      const sign = side === 'L' ? -1 : 1;
      add(boneSpec(`ear_${side}`, 'head', [sign * 0.08 * s, shoulderY + neckLen + 0.14 * s, -0.02 * s + hunch * 2], 0.10 * s));
    }
  }
  if (p.horn) {
    for (const side of ['L', 'R']) {
      const sign = side === 'L' ? -1 : 1;
      add(boneSpec(`horn_${side}`, 'head', [sign * 0.12 * s, shoulderY + neckLen + 0.22 * s, -0.02 * s + hunch * 2], 0.35 * s));
    }
  }
  // Duoi.
  const tailN = p.tailSegments ?? 0;
  if (tailN > 0) {
    const tailLen = (p.tailLength ?? 0.3) * s;
    const segLen = tailLen / tailN;
    const dir = vNorm([0, 0.15, -1]);
    const base = [0, hipY + 0.05 * s, -0.15 * s];
    let prev = 'hips';
    for (let i = 0; i < tailN; i++) {
      const nm = `tail_${i + 1}`;
      add(boneSpec(nm, prev, vAdd(base, vScale(dir, segLen * i)), segLen, { connected: i > 0 }));
      prev = nm;
    }
  }
  // Canh.
  const wingN = p.wingSegments ?? 0;
  if (wingN > 0) {
    const wingLen = (p.wingLength ?? 0.9) * s;
    const segLen = wingLen / wingN;
    const chestPos = byName().get('chest').pos;
    for (const side of ['L', 'R']) {
      const sign = side === 'L' ? -1 : 1;
      const dir = vNorm([sign * -1, 0.25, -0.25]);
      const base = [chestPos[0] + sign * -0.20 * s, chestPos[1] + 0.10 * s, chestPos[2] - 0.18 * s];
      let prev = 'chest';
      for (let i = 0; i < wingN; i++) {
        const nm = i === 0 ? `wing_${side}` : `wing_${side}_${i + 1}`;
        add(boneSpec(nm, prev, vAdd(base, vScale(dir, segLen * i)), segLen, { connected: i > 0 }));
        prev = nm;
      }
    }
  }
  // Tay (T-pose ngang). Huong ra ngoai: L -> -X, R -> +X.
  const armTotal = H * armRatio;
  const upperLen = armTotal * 0.39;
  const lowerLen = armTotal * 0.37;
  const handLen = armTotal * 0.24;
  const shoulderLen = 0.06 * s;
  const armPairs = [{ tag: '', scale: 1, yOff: -0.03 * s }];
  if (p.extraArms) {
    for (let k = 2; k <= p.extraArms + 1; k++) {
      armPairs.push({ tag: String(k), scale: 0.85, yOff: -0.06 * s * (k - 1) });
    }
  }
  for (const pair of armPairs) {
    for (const side of ['L', 'R']) {
      const sign = side === 'L' ? -1 : 1;
      const dir = [sign, 0, 0];
      const sc = pair.scale;
      const shY = shoulderY + pair.yOff;
      const shName = `shoulder${pair.tag}_${side}`;
      const shPos = [sign * shoulderHalfW, shY, 0];
      add(boneSpec(shName, 'chest', shPos, shoulderLen * sc));
      const uaName = `upperArm${pair.tag}_${side}`;
      const uaPos = vAdd(shPos, vScale(dir, shoulderLen * sc));
      add(boneSpec(uaName, shName, uaPos, upperLen * sc, { connected: true }));
      const laName = `lowerArm${pair.tag}_${side}`;
      const laPos = vAdd(uaPos, vScale(dir, upperLen * sc));
      add(boneSpec(laName, uaName, laPos, lowerLen * sc,
        { hingeAxis: 'z', minDeg: side === 'L' ? hinge.elbow.minDeg : -hinge.elbow.maxDeg, maxDeg: side === 'L' ? hinge.elbow.maxDeg : -hinge.elbow.minDeg, connected: true }));
      const haName = `hand${pair.tag}_${side}`;
      const haPos = vAdd(laPos, vScale(dir, lowerLen * sc));
      add(boneSpec(haName, laName, haPos, handLen * sc,
        { hingeAxis: 'x', minDeg: hinge.wrist.minDeg, maxDeg: hinge.wrist.maxDeg, connected: true }));
      if (p.twist) {
        add(boneSpec(`upperArmTwist${pair.tag}_${side}`, uaName, vAdd(uaPos, vScale(dir, upperLen * sc * 0.5)), 0.05 * s,
          { role: 'helper', metadata: { twist: true } }));
        add(boneSpec(`lowerArmTwist${pair.tag}_${side}`, laName, vAdd(laPos, vScale(dir, lowerLen * sc * 0.5)), 0.05 * s,
          { role: 'helper', metadata: { twist: true } }));
      }
      // Ngon tay.
      const fingerN = p.fingers ?? 0;
      if (fingerN > 0) {
        const fingerNames = ['thumb', 'index', 'middle', 'ring', 'pinky'].slice(0, fingerN);
        const fingerSegs = Math.max(1, p.fingerSegments ?? 2);
        const segLen = handLen * 0.30;
        for (const f of fingerNames) {
          const fDir = f === 'thumb' ? vNorm([sign * 0.4, -0.4, 0.8]) : dir;
          let fPrev = haName;
          let fPos = vAdd(haPos, vScale(fDir, handLen * 0.6));
          for (let i = 1; i <= fingerSegs; i++) {
            const fn = `${f}_${side}_${i}`;
            add(boneSpec(fn, fPrev, [...fPos], segLen, { connected: i > 1 }));
            fPrev = fn;
            fPos = vAdd(fPos, vScale(fDir, segLen));
          }
        }
      }
    }
  }
  // Chan.
  const ankleY = 0.03 * s;
  const legSpan = (hipY - 0.05 * s - ankleY) / 2;
  const upperLegLen = Math.max(0.05, legSpan);
  const lowerLegLen = Math.max(0.05, legSpan);
  for (const side of ['L', 'R']) {
    const sign = side === 'L' ? -1 : 1;
    const ulName = `upperLeg_${side}`;
    const ulPos = [sign * hipHalfW, hipY - 0.05 * s, 0];
    add(boneSpec(ulName, 'hips', ulPos, upperLegLen));
    const llName = `lowerLeg_${side}`;
    const llPos = [ulPos[0], ulPos[1] - upperLegLen, 0];
    add(boneSpec(llName, ulName, llPos, lowerLegLen,
      { hingeAxis: 'x', minDeg: hinge.knee.minDeg, maxDeg: hinge.knee.maxDeg, connected: true }));
    const ftName = `foot_${side}`;
    const ftPos = [llPos[0], llPos[1] - lowerLegLen, 0.05 * s];
    add(boneSpec(ftName, llName, ftPos, 0.14 * s,
      { hingeAxis: 'x', minDeg: hinge.ankle.minDeg, maxDeg: hinge.ankle.maxDeg }));
    if (p.twist) {
      add(boneSpec(`thighTwist_${side}`, ulName, [ulPos[0], ulPos[1] - upperLegLen * 0.5, 0], 0.05 * s,
        { role: 'helper', metadata: { twist: true } }));
      add(boneSpec(`shinTwist_${side}`, llName, [llPos[0], llPos[1] - lowerLegLen * 0.5, 0], 0.05 * s,
        { role: 'helper', metadata: { twist: true } }));
    }
    if (p.toe !== false) {
      add(boneSpec(`toe_${side}`, ftName, [ftPos[0], ftPos[1] - 0.01 * s, ftPos[2] + 0.12 * s], 0.10 * s,
        { hingeAxis: 'x', minDeg: -30, maxDeg: 50 }));
    }
  }
  // Sua lengthM than = khoang cach toi dau xuong ke tiep (de noi lien dung).
  const m = byName();
  const chainOrder = ['hips', ...Array.from({ length: spineN }, (_, i) => (i === 0 ? 'spine' : `spine_${i + 1}`)), 'chest',
    ...Array.from({ length: neckN }, (_, i) => (i === 0 ? 'neck' : `neck_${i + 1}`)), 'head'];
  for (let i = 0; i < chainOrder.length - 1; i++) {
    const a = m.get(chainOrder[i]);
    const b = m.get(chainOrder[i + 1]);
    if (a && b) a.lengthM = Math.max(0.02, vDist(a.pos, b.pos));
  }
  // ikChains.
  const ikChains = {};
  for (const side of ['L', 'R']) {
    ikChains[`arm_${side}`] = {
      root: `shoulder_${side}`, mid: `upperArm_${side}`, end: `lowerArm_${side}`, effector: `hand_${side}`,
      pole: [(side === 'L' ? -1 : 1) * (shoulderHalfW + 0.35 * s), shoulderY - 0.3 * s, -0.4 * s],
    };
    ikChains[`leg_${side}`] = {
      root: 'hips', mid: `upperLeg_${side}`, end: `lowerLeg_${side}`, effector: `foot_${side}`,
      pole: [(side === 'L' ? -1 : 1) * 0.15 * s, hipY * 0.5, 0.5 * s],
    };
  }
  if (p.extraArms) {
    for (let k = 2; k <= p.extraArms + 1; k++) {
      for (const side of ['L', 'R']) {
        ikChains[`arm${k}_${side}`] = {
          root: `shoulder${k}_${side}`, mid: `upperArm${k}_${side}`, end: `lowerArm${k}_${side}`, effector: `hand${k}_${side}`,
          pole: [(side === 'L' ? -1 : 1) * (shoulderHalfW + 0.3 * s), shoulderY - 0.5 * s, -0.4 * s],
        };
      }
    }
  }
  if (tailN > 0) {
    ikChains.tail = {
      root: 'hips', mid: 'tail_1', end: tailN > 1 ? 'tail_2' : 'tail_1', effector: `tail_${tailN}`,
      pole: [0, hipY + 0.3 * s, -1.2 * s],
    };
  }
  const armCount = 2 * (1 + (p.extraArms ?? 0));
  return {
    bones,
    heightM: H,
    legCount: 2,
    armCount,
    proportions: { headRatio, armRatio, legRatio, torsoRatio },
    hinge,
    ikChains,
    clips: [...TEMPLATE_CLIPS],
  };
}

function fixChainLengths(bones, chain) {
  const m = new Map(bones.map((b) => [b.name, b]));
  for (let i = 0; i < chain.length - 1; i++) {
    const a = m.get(chain[i]);
    const b = m.get(chain[i + 1]);
    if (a && b) a.lengthM = Math.max(0.02, vDist(a.pos, b.pos));
  }
}

/** buildQuadruped(p) — 4 chan, than ngang, dau truoc +Z, duoi sau -Z. */
function buildQuadruped(p) {
  const H = p.heightM ?? 0.9;
  const s = H / 0.9;
  const bodyLen = (p.bodyLength ?? 1.0) * s;
  const bones = [];
  const add = (b) => bones.push(b);
  add(boneSpec('hips', null, [0, H, -bodyLen * 0.35], 0.35 * s));
  add(boneSpec('spine', 'hips', [0, H + 0.03 * s, -bodyLen * 0.05], 0.35 * s, { connected: true }));
  add(boneSpec('chest', 'spine', [0, H + 0.05 * s, bodyLen * 0.30], 0.25 * s, { connected: true }));
  add(boneSpec('neck', 'chest', [0, H + 0.10 * s, bodyLen * 0.45], 0.20 * s, { connected: true }));
  add(boneSpec('head', 'neck', [0, H + 0.12 * s, bodyLen * 0.60], 0.28 * s, { connected: true }));
  fixChainLengths(bones, ['hips', 'spine', 'chest', 'neck', 'head']);
  add(boneSpec('jaw', 'head', [0, H + 0.06 * s, bodyLen * 0.60 + 0.18 * s], 0.12 * s, { hingeAxis: 'x', minDeg: -30, maxDeg: 5 }));
  for (const side of ['L', 'R']) {
    const sign = side === 'L' ? -1 : 1;
    add(boneSpec(`ear_${side}`, 'head', [sign * 0.08 * s, H + 0.26 * s, bodyLen * 0.58], 0.10 * s));
  }
  const tailN = p.tailSegments ?? 3;
  const tailLen = (p.tailLength ?? 0.75) * s;
  const segLen = tailLen / tailN;
  const tailDir = vNorm([0, 0.08, -1]);
  const tailBase = [0, H + 0.05 * s, -bodyLen * 0.35 - 0.30 * s];
  let prev = 'hips';
  for (let i = 0; i < tailN; i++) {
    add(boneSpec(`tail_${i + 1}`, prev, vAdd(tailBase, vScale(tailDir, segLen * i)), segLen, { connected: i > 0 }));
    prev = `tail_${i + 1}`;
  }
  const legLen = H * 0.95;
  const upLen = legLen * 0.53;
  const loLen = legLen * 0.47;
  const legs = [
    { tag: 'front', parent: 'chest', z: bodyLen * 0.35, hinge: { minDeg: -130, maxDeg: 0 } },
    { tag: 'hind', parent: 'hips', z: -bodyLen * 0.30, hinge: { minDeg: 0, maxDeg: 130 } },
  ];
  for (const leg of legs) {
    for (const side of ['L', 'R']) {
      const sign = side === 'L' ? -1 : 1;
      const upName = `${leg.tag}UpperLeg_${side}`;
      const upPos = [sign * 0.16 * s, H - 0.05 * s, leg.z];
      add(boneSpec(upName, leg.parent, upPos, upLen));
      const loName = `${leg.tag}LowerLeg_${side}`;
      const loPos = [upPos[0], upPos[1] - upLen, upPos[2]];
      add(boneSpec(loName, upName, loPos, loLen,
        { hingeAxis: 'x', minDeg: leg.hinge.minDeg, maxDeg: leg.hinge.maxDeg, connected: true }));
      const ftName = `${leg.tag}Foot_${side}`;
      const ftPos = [loPos[0], loPos[1] - loLen, loPos[2] + 0.06 * s];
      add(boneSpec(ftName, loName, ftPos, 0.10 * s, { hingeAxis: 'x', minDeg: -45, maxDeg: 45 }));
    }
  }
  const ikChains = {};
  for (const leg of legs) {
    for (const side of ['L', 'R']) {
      const key = leg.tag === 'front' ? `leg_F${side}` : `leg_B${side}`;
      ikChains[key] = {
        root: leg.parent, mid: `${leg.tag}UpperLeg_${side}`, end: `${leg.tag}LowerLeg_${side}`, effector: `${leg.tag}Foot_${side}`,
        pole: [side === 'L' ? -0.25 * s : 0.25 * s, H * 0.5, leg.z + (leg.tag === 'front' ? 0.3 : -0.3)],
      };
    }
  }
  ikChains.tail = { root: 'hips', mid: 'tail_1', end: 'tail_2', effector: `tail_${tailN}`, pole: [0, H + 0.2 * s, -1.2 * s] };
  return {
    bones,
    heightM: H,
    legCount: 4,
    armCount: 0,
    proportions: { headRatio: 0.15, armRatio: 0, legRatio: 1.0, torsoRatio: 0.6 },
    hinge: hingeFor(p),
    ikChains,
    clips: ['Idle', 'Walk', 'Gallop', 'Attack', 'Death'],
  };
}

/**
 * buildSpider(p) — 8 chan (4 moi ben: F/MF/MB/B), than 2 dot (hips + chest),
 * dau truoc. Ten chan theo mau 06: leg_FL / leg_FL_mid / leg_FL_tip
 * (06 chi co 6 chan; template nay co 8 chan theo yeu cau RIGA 2.1).
 */
function buildSpider(p) {
  const H = p.heightM ?? 0.5;
  const s = H / 0.5;
  const bones = [];
  const add = (b) => bones.push(b);
  add(boneSpec('hips', null, [0, H * 0.7, -0.12 * s], 0.22 * s));
  add(boneSpec('chest', 'hips', [0, H * 0.7 + 0.02 * s, 0.10 * s], 0.18 * s, { connected: true }));
  add(boneSpec('head', 'chest', [0, H * 0.7 + 0.04 * s, 0.28 * s], 0.10 * s, { connected: true }));
  const legDefs = [
    { tag: 'FL', side: 'L', attach: [-0.18, -0.02, 0.16], mid: [-0.22, -0.12, 0.06], tip: [-0.14, -0.18, 0.02] },
    { tag: 'FR', side: 'R', attach: [0.18, -0.02, 0.16], mid: [0.22, -0.12, 0.06], tip: [0.14, -0.18, 0.02] },
    { tag: 'MFL', side: 'L', attach: [-0.20, -0.02, 0.06], mid: [-0.24, -0.12, 0.02], tip: [-0.16, -0.18, 0.0] },
    { tag: 'MFR', side: 'R', attach: [0.20, -0.02, 0.06], mid: [0.24, -0.12, 0.02], tip: [0.16, -0.18, 0.0] },
    { tag: 'MBL', side: 'L', attach: [-0.20, -0.02, -0.06], mid: [-0.24, -0.12, -0.02], tip: [-0.16, -0.18, 0.0] },
    { tag: 'MBR', side: 'R', attach: [0.20, -0.02, -0.06], mid: [0.24, -0.12, -0.02], tip: [0.16, -0.18, 0.0] },
    { tag: 'BL', side: 'L', attach: [-0.18, -0.02, -0.16], mid: [-0.22, -0.12, -0.06], tip: [-0.14, -0.18, -0.02] },
    { tag: 'BR', side: 'R', attach: [0.18, -0.02, -0.16], mid: [0.22, -0.12, -0.06], tip: [0.14, -0.18, -0.02] },
  ];
  const chestPos = [0, H * 0.7 + 0.02 * s, 0.10 * s];
  const ikChains = {};
  for (const leg of legDefs) {
    const a = vAdd(chestPos, vScale(leg.attach, s));
    const m = vAdd(chestPos, vScale(leg.mid, s));
    const t = vAdd(chestPos, vScale(leg.tip, s));
    add(boneSpec(`leg_${leg.tag}`, 'chest', a, Math.max(0.02, vDist(a, m)), { side: leg.side }));
    add(boneSpec(`leg_${leg.tag}_mid`, `leg_${leg.tag}`, m, Math.max(0.02, vDist(m, t)),
      { hingeAxis: 'x', minDeg: -120, maxDeg: 120, connected: true, side: leg.side }));
    add(boneSpec(`leg_${leg.tag}_tip`, `leg_${leg.tag}_mid`, t, 0.10 * s,
      { hingeAxis: 'x', minDeg: -90, maxDeg: 90, connected: true, side: leg.side }));
    ikChains[`leg_${leg.tag}`] = {
      root: 'chest', mid: `leg_${leg.tag}`, end: `leg_${leg.tag}_mid`, effector: `leg_${leg.tag}_tip`,
      pole: [leg.side === 'L' ? -0.5 * s : 0.5 * s, H * 0.4, leg.attach[2] * s],
    };
  }
  fixChainLengths(bones, ['hips', 'chest', 'head']);
  return {
    bones,
    heightM: H,
    legCount: 8,
    armCount: 0,
    proportions: { headRatio: 0.22, armRatio: 0, legRatio: 1.07, torsoRatio: 0.89 },
    hinge: { knee: { axis: 'x', minDeg: -120, maxDeg: 120 }, ankle: { axis: 'x', minDeg: -90, maxDeg: 90 } },
    ikChains,
    clips: ['Idle', 'Walk', 'Attack'],
  };
}

/**
 * createBoneTemplate(kind, params={}) — skeleton mau theo loai.
 * kind: 'human' | 'quadruped' | 'monster' | 'spider'.
 * params: tham so cho builder (heightM, headRatio, ..., xem buildHumanoid).
 * Tra skeleton {bones, id, kind, label, heightM, legCount, armCount,
 * proportions, hinge, ikChains, clips} — pos TUYET DOI.
 */
export function createBoneTemplate(kind, params = {}) {
  const defs = {
    human: { label: 'Human', kind: 'human', build: () => buildHumanoid({ heightM: 1.8, ...(params ?? {}) }) },
    quadruped: { label: 'Quadruped', kind: 'quadruped', build: () => buildQuadruped({ heightM: 0.9, ...(params ?? {}) }) },
    monster: {
      label: 'Monster', kind: 'monster',
      build: () => buildHumanoid({
        heightM: 2.4, armRatio: 0.50, legRatio: 0.48, shoulderHalfW: 0.30, hipHalfW: 0.16,
        extraArms: 1, tailSegments: 4, tailLength: 1.4, wingSegments: 1, wingLength: 0.9,
        horn: true, jaw: true, ...(params ?? {}),
      }),
    },
    spider: { label: 'Spider', kind: 'nonhuman', build: () => buildSpider({ heightM: 0.5, ...(params ?? {}) }) },
  };
  const def = defs[kind];
  if (!def) throw new Error(`createBoneTemplate: kind không hợp lệ: ${String(kind)} (human | quadruped | monster | spider)`);
  const built = def.build();
  return {
    id: kind,
    kind: def.kind,
    label: def.label,
    heightM: built.heightM,
    legCount: built.legCount,
    armCount: built.armCount,
    bones: built.bones,
    proportions: built.proportions,
    hinge: built.hinge,
    ikChains: built.ikChains,
    clips: built.clips,
  };
}
