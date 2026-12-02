// 87-bone-shapes.js — RIGA 2.4 BONESHAPES (pha mo rong ngoai 2.060 muc)
// Lam gi: BONE SHAPES (hinh hien thi cua xuong) dang du lieu THUAN:
//   thu vien shape co san (hop, cau, capsule, tru, non, vong, mui ten,
//   chu thap, bat dien, mat phang, kim cuong, hinh xuong, hinh nguoi),
//   gan shape cho xuong/control, chinh kich thuoc/xoay/do trong suot/mau,
//   shape theo loai xuong (control = to ro, deform = nho, mechanism = an),
//   luu shape thanh preset (object thuan, JSON duoc, KHONG localStorage)
//   va load lai duoc, do duoc (so xuong da gan shape, kich thuoc shape).
// Gioi han:
//   - KHONG import 'three', KHONG DOM, KHONG fetch/localStorage, toan thuan.
//   - Shape la OBJECT MO TA (type + size + rotation + color + opacity),
//     khong phai mesh three that; shapeToMeshSpec() tra mo ta geometry/
//     material theo quy uoc three.js de UI/renderer dung lai (khong tao
//     THREE.* o day vi Node khong co three).
//   - Moi ham KHONG mutate input (tra ban copy moi); sai thi throw Error
//     ro rang (theo quy uoc module 85/86).
//   - Don vi met, do. Shape mac dinh quay theo truc doc xuong (+Y local).
//   - Ghi chu: shape chi la hien thi — khong anh huong skin/weight/IK.

function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function isVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
}
function isNum(n) { return typeof n === 'number' && Number.isFinite(n); }
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function round6(n) { return Math.round(n * 1e6) / 1e6; }

/** Thu vien shape: mo ta geometry three tuong ung + kich thuoc mac dinh (m). */
export const BONE_SHAPE_TYPES = Object.freeze({
  box: {
    label: 'Hộp', geometry: 'BoxGeometry', defaultSize: [0.06, 0.06, 0.06],
    description: 'Hộp vuông — control tổng, khớp lớn.',
  },
  sphere: {
    label: 'Cầu', geometry: 'SphereGeometry', defaultSize: [0.05, 0.05, 0.05],
    description: 'Hình cầu — khớp tròn, đầu xương, deform nhỏ.',
  },
  capsule: {
    label: 'Viên nang', geometry: 'CapsuleGeometry', defaultSize: [0.04, 0.12, 0.04],
    description: 'Viên nang dọc +Y — thân xương, chi.',
  },
  cylinder: {
    label: 'Trụ', geometry: 'CylinderGeometry', defaultSize: [0.04, 0.12, 0.04],
    description: 'Hình trụ dọc +Y — xương dài, trục xoay.',
  },
  cone: {
    label: 'Nón', geometry: 'ConeGeometry', defaultSize: [0.06, 0.12, 0.06],
    description: 'Hình nón, đỉnh hướng +Y — hướng, mũi tên đơn.',
  },
  torus: {
    label: 'Vòng', geometry: 'TorusGeometry', defaultSize: [0.09, 0.09, 0.02],
    description: 'Vòng tròn trong mặt phẳng XY — vòng xoay, khớp xoay.',
  },
  arrow: {
    label: 'Mũi tên', geometry: 'ArrowGeometry', defaultSize: [0.05, 0.16, 0.05],
    description: 'Mũi tên dọc +Y (thân + đầu nón) — control hướng, IK target.',
  },
  cross: {
    label: 'Chữ thập', geometry: 'CrossGeometry', defaultSize: [0.08, 0.08, 0.08],
    description: 'Chữ thập 3 trục — control helper, tâm xoay.',
  },
  octahedron: {
    label: 'Bát diện', geometry: 'OctahedronGeometry', defaultSize: [0.07, 0.07, 0.07],
    description: 'Bát diện (kim cương 8 mặt) — xương thường, gọn, dễ nhìn.',
  },
  plane: {
    label: 'Mặt phẳng', geometry: 'PlaneGeometry', defaultSize: [0.1, 0.1, 0.001],
    description: 'Mặt phẳng mỏng — đánh dấu mặt phẳng, sàn, gương.',
  },
  diamond: {
    label: 'Kim cương', geometry: 'DiamondGeometry', defaultSize: [0.05, 0.09, 0.05],
    description: 'Kim cương dài — control tay/chân, điểm nhấn.',
  },
  bone: {
    label: 'Hình xương', geometry: 'BoneGeometry', defaultSize: [0.05, 0.14, 0.05],
    description: 'Hình xương cổ điển (2 đầu tròn + thân) — xương deform.',
  },
  humanoid: {
    label: 'Hình người', geometry: 'HumanoidGeometry', defaultSize: [0.12, 0.2, 0.06],
    description: 'Hình người thu nhỏ (đầu + thân + chi) — control master/root.',
  },
});

/** Kieu shape theo role xuong (module 27: BONE_ROLES). */
export const ROLE_SHAPE_DEFAULTS = Object.freeze({
  control: { type: 'arrow', sizeScale: 1.6, opacity: 1, visible: true },
  deform: { type: 'sphere', sizeScale: 0.6, opacity: 0.9, visible: true },
  mechanism: { type: 'box', sizeScale: 0.5, opacity: 0.15, visible: false },
  helper: { type: 'cross', sizeScale: 1.0, opacity: 0.85, visible: true },
  master: { type: 'humanoid', sizeScale: 2.0, opacity: 1, visible: true },
  root: { type: 'box', sizeScale: 1.8, opacity: 1, visible: true },
  bone: { type: 'octahedron', sizeScale: 1.0, opacity: 0.9, visible: true },
  end: { type: 'sphere', sizeScale: 0.4, opacity: 0.8, visible: true },
});

/** Mau mac dinh theo role (khop BONE_ROLES module 27). */
export const ROLE_SHAPE_COLORS = Object.freeze({
  control: '#e63946', deform: '#ffb703', mechanism: '#9d4edd', helper: '#8ecae6',
  master: '#06d6a0', root: '#118ab2', bone: '#adb5bd', end: '#6c757d',
});

export const SHAPE_PRESET_VERSION = 1;

/** listBoneShapeTypes() => [type...] (13 loai). */
export function listBoneShapeTypes() { return Object.keys(BONE_SHAPE_TYPES); }

/**
 * createBoneShape(type, opts={}) => shape object thuan:
 *   {type, size:[sx,sy,sz] (m), rotationDeg:[rx,ry,rz], color, opacity,
 *    visible, wireframe, params?}
 * opts: size? (vec3 hoac so — so thi dong deu 3 chieu), rotationDeg?,
 *   color? (chuoi), opacity? (0..1, kep), visible? (mac dinh true),
 *   wireframe? (mac dinh false), params? (object — vd {radius, segments}).
 * Throw neu type khong co trong thu vien, size <= 0, opacity ngoai [0,1].
 */
export function createBoneShape(type, opts = {}) {
  if (typeof type !== 'string' || !BONE_SHAPE_TYPES[type]) {
    throw new Error(`createBoneShape: type không hợp lệ: ${String(type)} (dùng listBoneShapeTypes())`);
  }
  const lib = BONE_SHAPE_TYPES[type];
  let size = lib.defaultSize;
  if (opts.size !== undefined) {
    if (isNum(opts.size)) {
      if (opts.size <= 0) throw new Error(`createBoneShape: size phải > 0, nhận được ${opts.size}`);
      size = [opts.size, opts.size, opts.size];
    } else if (isVec3(opts.size)) {
      if (opts.size.some((s) => s <= 0)) throw new Error(`createBoneShape: mọi chiều size phải > 0, nhận được ${JSON.stringify(opts.size)}`);
      size = [...opts.size];
    } else {
      throw new Error('createBoneShape: size phải là số hoặc [sx, sy, sz]');
    }
  }
  let rotationDeg = [0, 0, 0];
  if (opts.rotationDeg !== undefined) {
    if (!isVec3(opts.rotationDeg)) throw new Error('createBoneShape: rotationDeg phải là [rx, ry, rz] (độ)');
    rotationDeg = [...opts.rotationDeg];
  }
  let opacity = 1;
  if (opts.opacity !== undefined) {
    if (!isNum(opts.opacity)) throw new Error('createBoneShape: opacity phải là số');
    opacity = clamp(opts.opacity, 0, 1);
  }
  if (opts.color !== undefined && (typeof opts.color !== 'string' || opts.color === '')) {
    throw new Error('createBoneShape: color phải là chuỗi không rỗng');
  }
  const shape = {
    type,
    size: size.map(round6),
    rotationDeg: rotationDeg.map(round6),
    color: opts.color ?? '#adb5bd',
    opacity,
    visible: opts.visible !== false,
    wireframe: !!opts.wireframe,
  };
  if (opts.params !== undefined) {
    if (!opts.params || typeof opts.params !== 'object' || Array.isArray(opts.params)) {
      throw new Error('createBoneShape: params phải là object');
    }
    shape.params = deepCopy(opts.params);
  }
  return shape;
}

/**
 * shapeToMeshSpec(shape) => mo ta mesh theo quy uoc three.js (KHONG tao
 * THREE.* that): {geometry:{type, args}, material:{color, transparent,
 * opacity, wireframe}, scale, rotationDeg}.
 * args suy tu size: Box [sx,sy,sz], Sphere [r, 24, 16], Capsule [r, len],
 * Cylinder [rTop, rBottom, h], Cone [r, h], Torus [R, tube], Octahedron [r],
 * con lai dung size goc (renderer tu xu ly theo type).
 */
export function shapeToMeshSpec(shape) {
  if (!shape || typeof shape !== 'object' || !BONE_SHAPE_TYPES[shape.type]) {
    throw new Error('shapeToMeshSpec: shape không hợp lệ (type phải có trong thư viện)');
  }
  if (!isVec3(shape.size) || shape.size.some((s) => s <= 0)) {
    throw new Error('shapeToMeshSpec: shape.size phải là [sx, sy, sz] > 0');
  }
  const [sx, sy, sz] = shape.size;
  const geo = BONE_SHAPE_TYPES[shape.type].geometry;
  let args;
  switch (shape.type) {
    case 'box': args = [sx, sy, sz]; break;
    case 'sphere': args = [sx / 2, 24, 16]; break;
    case 'capsule': args = [Math.min(sx, sz) / 2, Math.max(0, sy - Math.min(sx, sz))]; break;
    case 'cylinder': args = [sx / 2, sz / 2, sy, 16]; break;
    case 'cone': args = [sx / 2, sy, 16]; break;
    case 'torus': args = [sx / 2, Math.max(0.002, sz / 2), 8, 32]; break;
    case 'octahedron': args = [sx / 2]; break;
    case 'diamond': args = [sx / 2, sy / 2, sz / 2]; break;
    case 'plane': args = [sx, sy]; break;
    default: args = [sx, sy, sz];
  }
  return {
    geometry: { type: geo, args: args.map(round6) },
    material: {
      color: shape.color ?? '#adb5bd',
      transparent: (shape.opacity ?? 1) < 1,
      opacity: shape.opacity ?? 1,
      wireframe: !!shape.wireframe,
    },
    scale: [1, 1, 1],
    rotationDeg: isVec3(shape.rotationDeg) ? [...shape.rotationDeg] : [0, 0, 0],
    visible: shape.visible !== false,
  };
}

/** shapeMaxSizeM(shape) => chieu lon nhat (m). shapeBoundingRadiusM => ban kinh bao (m). */
export function shapeMaxSizeM(shape) {
  if (!shape || !isVec3(shape.size)) throw new Error('shapeMaxSizeM: shape.size phải là [sx, sy, sz]');
  return Math.max(...shape.size);
}
export function shapeBoundingRadiusM(shape) {
  if (!shape || !isVec3(shape.size)) throw new Error('shapeBoundingRadiusM: shape.size phải là [sx, sy, sz]');
  return Math.hypot(...shape.size) / 2;
}

/**
 * defaultShapeForRole(role, boneLengthM=0.1) => shape mac dinh theo role.
 * control = to ro (arrow ×1.6), deform = nho (sphere ×0.6),
 * mechanism = an (visible=false, opacity 0.15), con lai theo bang.
 * size co so = max(boneLengthM, 0.02) * sizeScale, giu ti le shape goc.
 */
export function defaultShapeForRole(role, boneLengthM = 0.1) {
  const def = ROLE_SHAPE_DEFAULTS[role] ?? ROLE_SHAPE_DEFAULTS.bone;
  const lib = BONE_SHAPE_TYPES[def.type];
  const base = Math.max(isNum(boneLengthM) && boneLengthM > 0 ? boneLengthM : 0.1, 0.02);
  const ref = Math.max(...lib.defaultSize);
  const size = lib.defaultSize.map((s) => round6((s / ref) * base * def.sizeScale));
  return createBoneShape(def.type, {
    size,
    color: ROLE_SHAPE_COLORS[role] ?? ROLE_SHAPE_COLORS.bone,
    opacity: def.opacity,
    visible: def.visible,
  });
}

// --- Gan / go / chinh shape (shapes = map {boneName: shape}, thuan) -----------

function checkShapesMap(shapes, fn) {
  if (!shapes || typeof shapes !== 'object' || Array.isArray(shapes)) {
    throw new Error(`${fn}: shapes phải là object {boneName: shape}`);
  }
  return shapes;
}

/**
 * assignShape(shapes, boneName, shape) => map moi (deep copy) da gan shape.
 * shape co the la object shape hoac type string ('arrow' -> createBoneShape).
 * Throw neu boneName rong hoac shape khong hop le.
 */
export function assignShape(shapes, boneName, shape) {
  checkShapesMap(shapes, 'assignShape');
  if (typeof boneName !== 'string' || boneName === '') throw new Error('assignShape: boneName phải là chuỗi không rỗng');
  const resolved = typeof shape === 'string' ? createBoneShape(shape) : shape;
  if (!resolved || typeof resolved !== 'object' || !BONE_SHAPE_TYPES[resolved.type]) {
    throw new Error('assignShape: shape không hợp lệ (phải là object shape hoặc type string trong thư viện)');
  }
  const out = deepCopy(shapes);
  out[boneName] = deepCopy(resolved);
  return out;
}

/**
 * assignShapeForBone(skeleton, shapes, boneName, shape?) — nhu assignShape
 * nhung KIEM TRA xuong co trong skeleton; shape mac dinh = theo role cua
 * xuong do. Tra {shapes, bone, role}.
 */
export function assignShapeForBone(skeleton, shapes, boneName, shape) {
  checkShapesMap(shapes, 'assignShapeForBone');
  if (!skeleton || !Array.isArray(skeleton.bones)) throw new Error('assignShapeForBone: skeleton cần bones[]');
  const bone = skeleton.bones.find((b) => b.name === boneName);
  if (!bone) throw new Error(`assignShapeForBone: không có xương '${boneName}' trong skeleton`);
  const resolved = shape === undefined
    ? defaultShapeForRole(bone.role ?? 'bone', bone.lengthM ?? 0.1)
    : (typeof shape === 'string' ? createBoneShape(shape) : shape);
  return { shapes: assignShape(shapes, boneName, resolved), bone: boneName, role: bone.role ?? 'bone' };
}

/**
 * assignShapesForRoles(skeleton, shapes={}) => {shapes, assigned, byRole}
 * Gan shape mac dinh theo role cho MOI xuong trong skeleton (ghi de shape
 * cu neu co). assigned = tong so xuong duoc gan; byRole = {role: count}.
 */
export function assignShapesForRoles(skeleton, shapes = {}) {
  checkShapesMap(shapes, 'assignShapesForRoles');
  if (!skeleton || !Array.isArray(skeleton.bones)) throw new Error('assignShapesForRoles: skeleton cần bones[]');
  let out = deepCopy(shapes);
  const byRole = {};
  for (const bone of skeleton.bones) {
    const role = bone.role ?? 'bone';
    out = assignShape(out, bone.name, defaultShapeForRole(role, bone.lengthM ?? 0.1));
    byRole[role] = (byRole[role] ?? 0) + 1;
  }
  return { shapes: out, assigned: skeleton.bones.length, byRole };
}

/** removeShape(shapes, boneName) => map moi da go shape (khong loi neu chua co). */
export function removeShape(shapes, boneName) {
  checkShapesMap(shapes, 'removeShape');
  const out = deepCopy(shapes);
  delete out[boneName];
  return out;
}

/** getShape(shapes, boneName) => shape (deep copy) hoac null neu chua gan. */
export function getShape(shapes, boneName) {
  checkShapesMap(shapes, 'getShape');
  return shapes[boneName] ? deepCopy(shapes[boneName]) : null;
}

/** countShapedBones(shapes) => so xuong da gan shape. */
export function countShapedBones(shapes) {
  checkShapesMap(shapes, 'countShapedBones');
  return Object.keys(shapes).length;
}

// --- Chinh thuoc tinh shape (tra shape moi, khong mutate) ---------------------

function checkShape(shape, fn) {
  if (!shape || typeof shape !== 'object' || !BONE_SHAPE_TYPES[shape.type]) {
    throw new Error(`${fn}: shape không hợp lệ`);
  }
  return deepCopy(shape);
}

/** setShapeSize(shape, size) — size so (dong deu) hoac [sx,sy,sz] > 0. */
export function setShapeSize(shape, size) {
  const out = checkShape(shape, 'setShapeSize');
  if (isNum(size)) {
    if (size <= 0) throw new Error(`setShapeSize: size phải > 0, nhận được ${size}`);
    out.size = [size, size, size];
  } else if (isVec3(size)) {
    if (size.some((s) => s <= 0)) throw new Error(`setShapeSize: mọi chiều size phải > 0, nhận được ${JSON.stringify(size)}`);
    out.size = [...size];
  } else {
    throw new Error('setShapeSize: size phải là số hoặc [sx, sy, sz]');
  }
  out.size = out.size.map(round6);
  return out;
}

/** scaleShape(shape, factor) — nhan kich thuoc theo ti le (factor > 0). */
export function scaleShape(shape, factor) {
  const out = checkShape(shape, 'scaleShape');
  if (!isNum(factor) || factor <= 0) throw new Error(`scaleShape: factor phải > 0, nhận được ${String(factor)}`);
  out.size = out.size.map((s) => round6(s * factor));
  return out;
}

/** setShapeRotation(shape, rotationDeg [rx,ry,rz] do). */
export function setShapeRotation(shape, rotationDeg) {
  const out = checkShape(shape, 'setShapeRotation');
  if (!isVec3(rotationDeg)) throw new Error('setShapeRotation: rotationDeg phải là [rx, ry, rz] (độ)');
  out.rotationDeg = rotationDeg.map(round6);
  return out;
}

/** setShapeOpacity(shape, opacity) — kep ve [0,1]. */
export function setShapeOpacity(shape, opacity) {
  const out = checkShape(shape, 'setShapeOpacity');
  if (!isNum(opacity)) throw new Error('setShapeOpacity: opacity phải là số');
  out.opacity = clamp(opacity, 0, 1);
  return out;
}

/** setShapeColor(shape, color) — chuoi khong rong. */
export function setShapeColor(shape, color) {
  const out = checkShape(shape, 'setShapeColor');
  if (typeof color !== 'string' || color === '') throw new Error('setShapeColor: color phải là chuỗi không rỗng');
  out.color = color;
  return out;
}

/** setShapeVisible(shape, visible=true) — an/hien shape. */
export function setShapeVisible(shape, visible = true) {
  const out = checkShape(shape, 'setShapeVisible');
  out.visible = !!visible;
  return out;
}

// --- Do luong -----------------------------------------------------------------

/**
 * measureShapes(shapes, skeleton=null) =>
 *   {assignedCount, totalBones, coveragePct, visibleCount, hiddenCount,
 *    avgSizeM, maxSizeM, byType:{type: count}, byRole?:{role: count}}
 * totalBones/coveragePct/byRole chi co khi truyen skeleton.
 */
export function measureShapes(shapes, skeleton = null) {
  checkShapesMap(shapes, 'measureShapes');
  const names = Object.keys(shapes);
  const byType = {};
  let visibleCount = 0;
  let sumMax = 0;
  let maxSize = 0;
  for (const name of names) {
    const s = shapes[name];
    byType[s.type] = (byType[s.type] ?? 0) + 1;
    if (s.visible !== false) visibleCount++;
    const m = shapeMaxSizeM(s);
    sumMax += m;
    if (m > maxSize) maxSize = m;
  }
  const out = {
    assignedCount: names.length,
    totalBones: null,
    coveragePct: null,
    visibleCount,
    hiddenCount: names.length - visibleCount,
    avgSizeM: names.length > 0 ? round6(sumMax / names.length) : 0,
    maxSizeM: round6(maxSize),
    byType,
  };
  if (skeleton && Array.isArray(skeleton.bones)) {
    const byRole = {};
    for (const bone of skeleton.bones) {
      if (shapes[bone.name]) {
        const role = bone.role ?? 'bone';
        byRole[role] = (byRole[role] ?? 0) + 1;
      }
    }
    out.totalBones = skeleton.bones.length;
    out.coveragePct = skeleton.bones.length > 0
      ? round6((names.length / skeleton.bones.length) * 100) : 0;
    out.byRole = byRole;
  }
  return out;
}

// --- Preset (object thuan, JSON duoc, KHONG localStorage) ----------------------

/** serializeShapes(shapes) => chuoi JSON. deserializeShapes(text) => map (validate). */
export function serializeShapes(shapes) {
  checkShapesMap(shapes, 'serializeShapes');
  for (const [name, s] of Object.entries(shapes)) {
    if (!s || typeof s !== 'object' || !BONE_SHAPE_TYPES[s.type]) {
      throw new Error(`serializeShapes: shape của '${name}' không hợp lệ`);
    }
  }
  return JSON.stringify(shapes);
}
export function deserializeShapes(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('deserializeShapes: JSON không hợp lệ');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('deserializeShapes: JSON phải là object {boneName: shape}');
  }
  const out = {};
  for (const [name, s] of Object.entries(parsed)) {
    if (!s || typeof s !== 'object' || !BONE_SHAPE_TYPES[s.type]) {
      throw new Error(`deserializeShapes: shape của '${name}' không hợp lệ (type lạ)`);
    }
    out[name] = createBoneShape(s.type, {
      size: s.size, rotationDeg: s.rotationDeg, color: s.color,
      opacity: s.opacity, visible: s.visible, wireframe: s.wireframe, params: s.params,
    });
  }
  return out;
}

/**
 * saveShapePreset(shapes, name, opts={}) => preset object thuan:
 *   {name, version: 1, shapes, createdAt?}
 * opts.createdAt: chuoi ISO (neu khong truyen thi khong co truong nay —
 *   de preset xac dinh, test round-trip khong phu thuoc thoi gian).
 */
export function saveShapePreset(shapes, name, opts = {}) {
  checkShapesMap(shapes, 'saveShapePreset');
  if (typeof name !== 'string' || name === '') throw new Error('saveShapePreset: name phải là chuỗi không rỗng');
  const preset = { name, version: SHAPE_PRESET_VERSION, shapes: deepCopy(shapes) };
  if (opts.createdAt !== undefined) preset.createdAt = opts.createdAt;
  if (opts.description !== undefined) preset.description = opts.description;
  return preset;
}

/** loadShapePreset(preset) => map shapes (validate version + tung shape). */
export function loadShapePreset(preset) {
  if (!preset || typeof preset !== 'object' || Array.isArray(preset)) {
    throw new Error('loadShapePreset: preset phải là object');
  }
  if (preset.version !== SHAPE_PRESET_VERSION) {
    throw new Error(`loadShapePreset: version không hỗ trợ: ${String(preset.version)} (cần ${SHAPE_PRESET_VERSION})`);
  }
  return deserializeShapes(JSON.stringify(preset.shapes ?? {}));
}

/** presetToJson(preset) / presetFromJson(text) — JSON round-trip cho preset. */
export function presetToJson(preset) {
  if (!preset || typeof preset !== 'object') throw new Error('presetToJson: preset phải là object');
  return JSON.stringify(preset);
}
export function presetFromJson(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('presetFromJson: JSON không hợp lệ');
  }
  return loadShapePreset(parsed);
}
