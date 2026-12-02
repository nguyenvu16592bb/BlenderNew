// 88-auto-mirror.js — RIGA 2.4 AUTOMIRROR (pha mo rong ngoai 2.060 muc)
// Lam gi: AUTOMATIC MIRROR (guong tu dong) dang du lieu THUAN:
//   mirror xuong + pose + weight + constraint qua mat phang (X/Y/Z tuy chon);
//   tu nhan cap trai/phai theo ten (_L/_R, .L/.R, -L/-R, Left/Right);
//   mirror ca chuoi IK (target + pole); mirror animation clip (do sai so
//   doi xung bang do/mm); xem truoc ket qua truoc khi ap dung (ham tra ban
//   xem truoc, chua ap dung); xu ly ten khong theo quy uoc (tra danh sach
//   xuong nao khong mirror duoc + ly do ro rang).
//   + tich hop: shape cua xuong mirror tu mirror theo (mirrorShape /
//     mirrorShapes); mirror xong van giu IK/FK blend
//     (verifyBlendPreserved — kiem tra blend weight sau mirror khong doi).
// Gioi han:
//   - KHONG import 'three', KHONG DOM, KHONG fetch/localStorage, toan thuan.
//   - Moi ham KHONG mutate input (tra ban copy moi); sai thi throw Error
//     ro rang, hoac tra {ok:false, errors[]} voi ham tra ket qua tong hop.
//   - Quy uoc trai/phai mac dinh theo module 27: _L o -X, _R o +X; mat
//     phang guong mac dinh YZ (dao dau X). Euler XYZ (do) theo module 02:
//     ma tran R = Rx * Ry * Rz; guong xoay: M' = S * M * S (S = diag phan
//     xa, S = S^-1). Gan gimbal lock (|ry| ~ 90°) Euler mat chinh xac —
//     gioi han cua Euler, khong phai bug; dung quaternion khi can tranh lock.
//   - Don vi met, do; sai so vi tri do bang mm.

function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function isVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
}
function isNum(n) { return typeof n === 'number' && Number.isFinite(n); }
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function wrapDeg(a) { return ((a + 180) % 360 + 360) % 360 - 180; }
function round6(n) { const r = Math.round(n * 1e6) / 1e6; return r === 0 ? 0 : r; }

/** Mat phang guong: truc nao bi dao dau (0=X, 1=Y, 2=Z). */
export const MIRROR_PLANES = Object.freeze({
  YZ: { axis: 0, label: 'YZ (đảo X — trái/phải)', flip: [-1, 1, 1] },
  XZ: { axis: 1, label: 'XZ (đảo Y — trên/dưới)', flip: [1, -1, 1] },
  XY: { axis: 2, label: 'XY (đảo Z — trước/sau)', flip: [1, 1, -1] },
});

// --- Toan Euler <-> ma tran (XYZ, do; cuc bo, khong import module 02) --------

function eulerToMat(e) {
  const [x, y, z] = e.map((d) => (d * Math.PI) / 180);
  const cx = Math.cos(x), sx = Math.sin(x);
  const cy = Math.cos(y), sy = Math.sin(y);
  const cz = Math.cos(z), sz = Math.sin(z);
  // R = Rx * Ry * Rz
  return [
    [cy * cz, -cy * sz, sy],
    [cx * sz + sx * sy * cz, cx * cz - sx * sy * sz, -sx * cy],
    [sx * sz - cx * sy * cz, sx * cz + cx * sy * sz, cx * cy],
  ];
}
function matToEuler(m) {
  const sy = clamp(m[0][2], -1, 1);
  const y = Math.asin(sy);
  let x, z;
  if (Math.abs(sy) < 0.999999) {
    x = Math.atan2(-m[1][2], m[2][2]);
    z = Math.atan2(-m[0][1], m[0][0]);
  } else {
    // Gimbal lock: dat z = 0, x lay tu m[1][0]/m[1][1].
    z = 0;
    x = Math.atan2(m[1][0], m[1][1]);
  }
  return [x, y, z].map((r) => round6(wrapDeg((r * 180) / Math.PI)));
}
function matMul3(a, b) {
  const out = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      out[i][j] = a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j];
    }
  }
  return out;
}
function diagMat(s) {
  return [[s[0], 0, 0], [0, s[1], 0], [0, 0, s[2]]];
}
function angleBetweenEulerDeg(a, b) {
  const ma = eulerToMat(a), mb = eulerToMat(b);
  // Goc giua 2 xoay = acos((trace(Ma^T * Mb) - 1) / 2).
  const mt = [[ma[0][0], ma[1][0], ma[2][0]], [ma[0][1], ma[1][1], ma[2][1]], [ma[0][2], ma[1][2], ma[2][2]]];
  const prod = matMul3(mt, mb);
  const tr = prod[0][0] + prod[1][1] + prod[2][2];
  return (Math.acos(clamp((tr - 1) / 2, -1, 1)) * 180) / Math.PI;
}

// --- Nhan dang ten trai/phai ---------------------------------------------------

/**
 * mirrorBoneName(name) => {name: ten doi xung} hoac {name: null, reason}.
 * Ho tro: hau to _L/_R, .L/.R, -L/-R; tu Left/Right o cuoi hoac dau ten
 * (armLeft/armRight, LeftArm/RightArm); tien to L_/R_.
 * Ten khong theo quy uoc -> {name:null, reason} (khong throw).
 */
export function mirrorBoneName(name) {
  if (typeof name !== 'string' || name === '') {
    return { name: null, reason: 'tên rỗng hoặc không phải chuỗi' };
  }
  const swapSuffix = (suffixL, suffixR) => {
    if (name.endsWith(suffixL)) return name.slice(0, -suffixL.length) + suffixR;
    if (name.endsWith(suffixR)) return name.slice(0, -suffixR.length) + suffixL;
    return null;
  };
  for (const [l, r] of [['_L', '_R'], ['.L', '.R'], ['-L', '-R']]) {
    const swapped = swapSuffix(l, r);
    if (swapped) return { name: swapped, reason: null };
  }
  if (name.endsWith('Left')) return { name: name.slice(0, -4) + 'Right', reason: null };
  if (name.endsWith('Right')) return { name: name.slice(0, -5) + 'Left', reason: null };
  if (name.startsWith('Left')) return { name: 'Right' + name.slice(4), reason: null };
  if (name.startsWith('Right')) return { name: 'Left' + name.slice(5), reason: null };
  if (name.startsWith('L_')) return { name: 'R_' + name.slice(2), reason: null };
  if (name.startsWith('R_')) return { name: 'L_' + name.slice(2), reason: null };
  return { name: null, reason: 'không có hậu tố/tiền tố trái-phải (_L/_R, .L/.R, -L/-R, Left/Right, L_/R_)' };
}

/** sideOfName(name) => 'L' | 'R' | 'C' (giua/khong xac dinh). */
export function sideOfName(name) {
  if (typeof name !== 'string') return 'C';
  if (/(?:_L|\.L|-L|Left)$/.test(name) || /^Left/.test(name) || /^L_/.test(name)) return 'L';
  if (/(?:_R|\.R|-R|Right)$/.test(name) || /^Right/.test(name) || /^R_/.test(name)) return 'R';
  return 'C';
}

/**
 * detectMirrorPairs(skeleton) =>
 *   {pairs: [{left, right}], unpaired: [{name, reason}], center: [name...]}
 * Xuong giua (side C, khong co doi xung) vao `center` — guong giu nguyen
 * ten, chi dao vi tri. Xuong le co doi xung nhung doi xuong thieu -> unpaired.
 */
export function detectMirrorPairs(skeleton) {
  if (!skeleton || !Array.isArray(skeleton.bones)) {
    throw new Error('detectMirrorPairs: skeleton cần bones[]');
  }
  const names = new Set(skeleton.bones.map((b) => b.name));
  const pairs = [];
  const unpaired = [];
  const center = [];
  const seen = new Set();
  for (const bone of skeleton.bones) {
    const name = bone.name;
    if (seen.has(name)) continue;
    const { name: mirror, reason } = mirrorBoneName(name);
    if (!mirror) {
      center.push(name);
      seen.add(name);
      continue;
    }
    if (!names.has(mirror)) {
      unpaired.push({ name, reason: `không tìm thấy xương đối xứng '${mirror}' trong skeleton` });
      seen.add(name);
      continue;
    }
    const left = sideOfName(name) === 'L' ? name : mirror;
    const right = left === name ? mirror : name;
    pairs.push({ left, right });
    seen.add(name);
    seen.add(mirror);
  }
  return { pairs, unpaired, center };
}

/** listUnmirrorable(skeleton) => [{name, reason}] — xuong khong mirror duoc + ly do. */
export function listUnmirrorable(skeleton) {
  const { unpaired } = detectMirrorPairs(skeleton);
  return unpaired;
}

// --- Guong vi tri / xoay -------------------------------------------------------

function planeOf(plane) {
  if (typeof plane === 'string' && MIRROR_PLANES[plane]) return MIRROR_PLANES[plane];
  throw new Error(`mặt phẳng mirror phải là một trong: ${Object.keys(MIRROR_PLANES).join(', ')}`);
}

/** mirrorPosition(pos, plane='YZ') => pos moi da dao truc cua mat phang. */
export function mirrorPosition(pos, plane = 'YZ') {
  if (!isVec3(pos)) throw new Error('mirrorPosition: pos phải là [x, y, z] hữu hạn');
  const { flip } = planeOf(plane);
  return [pos[0] * flip[0], pos[1] * flip[1], pos[2] * flip[2]].map(round6);
}

/**
 * mirrorEulerDeg(eulerDeg, plane='YZ') => Euler (do) cua xoay da guong.
 * M' = S * M * S (S = diag phan xa). Guong 2 lan tra ve Euler goc (~0 sai so).
 */
export function mirrorEulerDeg(eulerDeg, plane = 'YZ') {
  if (!isVec3(eulerDeg)) throw new Error('mirrorEulerDeg: eulerDeg phải là [rx, ry, rz] (độ)');
  const { flip } = planeOf(plane);
  const s = diagMat(flip);
  const m = eulerToMat(eulerDeg);
  const mirrored = matMul3(matMul3(s, m), s);
  return matToEuler(mirrored);
}

// --- Guong pose ----------------------------------------------------------------

/**
 * mirrorPose(pose, opts={}) => {pose, mirrored:[ten...], skipped:[{bone, reason}]}
 * pose: {boneName: {rotDeg?, pos?, scale?}} (quy uoc module 02/68).
 * Xuong _L nhan xoay guong cua _R va nguoc lai; xuong giua giu ten,
 *   xoay guong + vi tri dao; xuong le khong co doi xuong -> skipped
 *   (ghi ro ly do). pos (world override) dao theo mat phang; scale giu nguyen.
 * opts: {plane='YZ', skeleton?} — neu co skeleton thi dung detectMirrorPairs
 *   de bao cao unpaired; khong co thi suy tu ten pose.
 */
export function mirrorPose(pose, opts = {}) {
  if (!pose || typeof pose !== 'object' || Array.isArray(pose)) {
    throw new Error('mirrorPose: pose phải là object {boneName: {rotDeg?, pos?, scale?}}');
  }
  const plane = opts.plane ?? 'YZ';
  planeOf(plane);
  const out = {};
  const mirrored = [];
  const skipped = [];
  const names = Object.keys(pose);
  const nameSet = new Set(names);
  const handled = new Set();
  for (const name of names) {
    if (handled.has(name)) continue;
    const { name: mirror, reason } = mirrorBoneName(name);
    const entry = pose[name];
    if (!mirror) {
      // Xuong giua: giu ten, guong xoay + vi tri.
      out[name] = mirrorPoseEntry(entry, plane);
      mirrored.push(name);
      handled.add(name);
      continue;
    }
    if (!nameSet.has(mirror)) {
      skipped.push({ bone: name, reason: `không có xương đối xứng '${mirror}' trong pose — bỏ qua, không đoán` });
      handled.add(name);
      continue;
    }
    out[mirror] = mirrorPoseEntry(entry, plane);
    out[name] = mirrorPoseEntry(pose[mirror], plane);
    mirrored.push(name, mirror);
    handled.add(name);
    handled.add(mirror);
  }
  return { pose: out, mirrored, skipped };
}

function mirrorPoseEntry(entry, plane) {
  if (!entry || typeof entry !== 'object') return {};
  const out = {};
  if (isVec3(entry.rotDeg)) out.rotDeg = mirrorEulerDeg(entry.rotDeg, plane);
  if (isVec3(entry.pos)) out.pos = mirrorPosition(entry.pos, plane);
  if (isVec3(entry.scale)) out.scale = [...entry.scale];
  for (const k of Object.keys(entry)) {
    if (!['rotDeg', 'pos', 'scale'].includes(k)) out[k] = deepCopy(entry[k]);
  }
  return out;
}

// --- Guong skeleton ------------------------------------------------------------

/**
 * mirrorSkeleton(skeleton, opts={}) =>
 *   {ok, skeleton, pairs, unpaired, center, changed, errors}
 * Guong TOAN BO skeleton: moi cap _L<->_R doi ten + dao vi tri theo mat
 * phang; xuong giua giu ten, chi dao vi tri; rollDeg guong theo xoay
 * (roll la xoay quanh truc doc xuong — guong YZ dao dau roll khi huong
 * xuong co thanh phan X; tinh chinh xac qua Euler: roll moi = roll cua
 * xoay guong khi huong xuong xoay theo S).
 * opts: {plane='YZ', replace=false} — replace=true cho phep ghi de xuong
 *   doi xuong da ton tai (mac dinh bao loi neu trung ten dich).
 * Guong 2 lan tra ve skeleton goc (ten + vi tri + roll ~0 sai so).
 */
export function mirrorSkeleton(skeleton, opts = {}) {
  try {
    if (!skeleton || !Array.isArray(skeleton.bones)) {
      throw new Error('mirrorSkeleton: skeleton cần bones[]');
    }
    const plane = opts.plane ?? 'YZ';
    const { flip } = planeOf(plane);
    const { pairs, unpaired, center } = detectMirrorPairs(skeleton);
    const nameMap = new Map();
    for (const { left, right } of pairs) {
      nameMap.set(left, right);
      nameMap.set(right, left);
    }
    const bones = skeleton.bones.map((bone) => {
      const copy = deepCopy(bone);
      const target = nameMap.get(bone.name);
      if (target) copy.name = target;
      copy.pos = [bone.pos[0] * flip[0], bone.pos[1] * flip[1], bone.pos[2] * flip[2]].map(round6);
      copy.side = sideOfName(copy.name);
      // Roll: guong xoay (rollDeg, 0, 0) qua mat phang roi lay lai rx.
      if (isNum(bone.rollDeg)) {
        copy.rollDeg = mirrorEulerDeg([bone.rollDeg, 0, 0], plane)[0];
      }
      return copy;
    });
    // Parent ref phai doi theo ten moi.
    for (const bone of bones) {
      if (bone.parent && nameMap.has(bone.parent)) bone.parent = nameMap.get(bone.parent);
    }
    const out = deepCopy(skeleton);
    out.bones = bones;
    const changed = pairs.flatMap(({ left, right }) => [
      { from: left, to: right }, { from: right, to: left },
    ]);
    for (const name of center) changed.push({ from: name, to: name });
    return { ok: true, skeleton: out, pairs, unpaired, center, changed, errors: [] };
  } catch (e) {
    return { ok: false, skeleton: null, pairs: [], unpaired: [], center: [], changed: [], errors: [e.message] };
  }
}

/**
 * previewMirrorSkeleton(skeleton, opts={}) => ban XEM TRUOC (chua ap dung):
 *   {applied:false, skeleton (ban guong du kien), pairs, unpaired, center,
 *    changed, summary}
 * Tuong tu mirrorSkeleton nhung danh dau applied:false + tom tat so luong
 * de UI hien truoc khi user bam Ap dung. Input khong bi doi (thuan).
 */
export function previewMirrorSkeleton(skeleton, opts = {}) {
  const result = mirrorSkeleton(skeleton, opts);
  if (!result.ok) return { ...result, applied: false };
  return {
    ...result,
    applied: false,
    summary: {
      totalBones: skeleton.bones.length,
      mirroredPairs: result.pairs.length,
      mirroredBones: result.pairs.length * 2,
      centerBones: result.center.length,
      unmirrorable: result.unpaired.length,
    },
  };
}

// --- Guong clip ----------------------------------------------------------------

/**
 * mirrorClip(clip, opts={}) => {clip, mirroredTracks:[ten...], skipped:[{track, reason}]}
 * clip: {tracks: {bone: {times, rotationsDeg?, positions?}}} (quy uoc 68).
 * Moi track doi ten sang doi xuong + guong rotationsDeg/positions tung frame.
 * Track xuong giua giu ten, chi guong gia tri. Track le khong co doi xuong
 * -> skipped (ghi ro ly do), KHONG tu tao track moi.
 */
export function mirrorClip(clip, opts = {}) {
  if (!clip || typeof clip !== 'object' || !clip.tracks || typeof clip.tracks !== 'object') {
    throw new Error('mirrorClip: clip cần tracks {bone: {times, rotationsDeg?, positions?}}');
  }
  const plane = opts.plane ?? 'YZ';
  planeOf(plane);
  const tracks = {};
  const mirroredTracks = [];
  const skipped = [];
  const names = Object.keys(clip.tracks);
  const nameSet = new Set(names);
  const handled = new Set();
  for (const name of names) {
    if (handled.has(name)) continue;
    const { name: mirror, reason } = mirrorBoneName(name);
    if (!mirror) {
      tracks[name] = mirrorTrack(clip.tracks[name], plane);
      mirroredTracks.push(name);
      handled.add(name);
      continue;
    }
    if (!nameSet.has(mirror)) {
      skipped.push({ track: name, reason: `không có track đối xứng '${mirror}' trong clip — bỏ qua, không đoán` });
      handled.add(name);
      continue;
    }
    tracks[mirror] = mirrorTrack(clip.tracks[name], plane);
    tracks[name] = mirrorTrack(clip.tracks[mirror], plane);
    mirroredTracks.push(name, mirror);
    handled.add(name);
    handled.add(mirror);
  }
  const out = deepCopy(clip);
  out.tracks = tracks;
  return { clip: out, mirroredTracks, skipped };
}

function mirrorTrack(track, plane) {
  if (!track || typeof track !== 'object') return {};
  const out = deepCopy(track);
  if (Array.isArray(track.rotationsDeg)) {
    out.rotationsDeg = track.rotationsDeg.map((r) => mirrorEulerDeg(r, plane));
  }
  if (Array.isArray(track.positions)) {
    out.positions = track.positions.map((p) => mirrorPosition(p, plane));
  }
  return out;
}

/**
 * measureMirrorSymmetry(poseA, poseB, plane='YZ', opts={}) =>
 *   {maxAngleDiffDeg, maxPosDiffMm, meanAngleDiffDeg, meanPosDiffMm,
 *    perBone: {bone: {angleDiffDeg, posDiffMm}}, symmetric}
 * So poseB voi mirror(poseA): neu poseB == mirror(poseA) thi moi sai so ~0.
 * Chi so cac xuong co mat o ca 2 pose (doi xuong cua poseA phai co trong
 * poseB); xuong thieu ghi vao missing (khong tinh vao max).
 * opts.toleranceDeg (mac dinh 0.5), toleranceMm (mac dinh 0.5).
 */
export function measureMirrorSymmetry(poseA, poseB, plane = 'YZ', opts = {}) {
  if (!poseA || typeof poseA !== 'object' || !poseB || typeof poseB !== 'object') {
    throw new Error('measureMirrorSymmetry: cần 2 pose object');
  }
  planeOf(plane);
  const mirrored = mirrorPose(poseA, { plane }).pose;
  const perBone = {};
  const missing = [];
  let maxAngle = 0;
  let maxPos = 0;
  let sumAngle = 0;
  let sumPos = 0;
  let count = 0;
  for (const [bone, entry] of Object.entries(mirrored)) {
    if (!poseB[bone]) {
      missing.push(bone);
      continue;
    }
    let angleDiff = 0;
    let posDiff = 0;
    if (isVec3(entry.rotDeg) && isVec3(poseB[bone].rotDeg)) {
      angleDiff = angleBetweenEulerDeg(entry.rotDeg, poseB[bone].rotDeg);
    }
    if (isVec3(entry.pos) && isVec3(poseB[bone].pos)) {
      posDiff = Math.hypot(
        entry.pos[0] - poseB[bone].pos[0],
        entry.pos[1] - poseB[bone].pos[1],
        entry.pos[2] - poseB[bone].pos[2],
      ) * 1000;
    }
    perBone[bone] = { angleDiffDeg: round6(angleDiff), posDiffMm: round6(posDiff) };
    maxAngle = Math.max(maxAngle, angleDiff);
    maxPos = Math.max(maxPos, posDiff);
    sumAngle += angleDiff;
    sumPos += posDiff;
    count++;
  }
  const toleranceDeg = opts.toleranceDeg ?? 0.5;
  const toleranceMm = opts.toleranceMm ?? 0.5;
  return {
    maxAngleDiffDeg: round6(maxAngle),
    maxPosDiffMm: round6(maxPos),
    meanAngleDiffDeg: count > 0 ? round6(sumAngle / count) : 0,
    meanPosDiffMm: count > 0 ? round6(sumPos / count) : 0,
    perBone,
    missing,
    comparedBones: count,
    symmetric: maxAngle <= toleranceDeg && maxPos <= toleranceMm,
  };
}

// --- Guong weight ----------------------------------------------------------------

/**
 * mirrorWeights(weights, opts={}) => {weights, mirrored:[ten...], skipped:[{bone, reason}]}
 * Ho tro 2 dang:
 *   (a) bone-weight map {boneName: weight} — doi ten sang doi xuong.
 *   (b) per-vertex map {vertexIndex: {boneName: weight}} — doi ten xuong
 *       trong tung vertex. Dang nao cung giu nguyen gia tri weight.
 * Xuong le khong co doi xuong -> skipped (ghi ro ly do), giu nguyen ten.
 */
export function mirrorWeights(weights, opts = {}) {
  if (!weights || typeof weights !== 'object' || Array.isArray(weights)) {
    throw new Error('mirrorWeights: weights phải là object {bone: weight} hoặc {vertexIndex: {bone: weight}}');
  }
  const out = {};
  const mirrored = [];
  const skipped = [];
  for (const [key, value] of Object.entries(weights)) {
    if (isNum(value)) {
      const { name: mirror, reason } = mirrorBoneName(key);
      if (!mirror) {
        out[key] = value;
        mirrored.push(key);
      } else if (weights[mirror] !== undefined) {
        out[mirror] = value;
        mirrored.push(key);
      } else {
        out[key] = value;
        skipped.push({ bone: key, reason: `không có weight đối xứng '${mirror}' — giữ nguyên tên` });
      }
    } else if (value && typeof value === 'object') {
      const entry = {};
      for (const [bone, w] of Object.entries(value)) {
        const { name: mirror, reason } = mirrorBoneName(bone);
        if (!mirror) {
          entry[bone] = w;
        } else {
          entry[mirror] = w;
        }
        if (mirror && !mirrored.includes(bone)) mirrored.push(bone);
      }
      out[key] = entry;
    } else {
      throw new Error(`mirrorWeights: weight của '${key}' phải là số hoặc object {bone: weight}`);
    }
  }
  return { weights: out, mirrored, skipped };
}

// --- Guong constraint + chuoi IK -------------------------------------------------

/**
 * mirrorConstraint(constraint, plane='YZ') => constraint moi da guong:
 * doi ten source/target (neu theo quy uoc), dao vi tri pole/target/offset.
 * Cac truong vi tri duoc xu ly: targetPos, polePos, position, offset.
 * Constraint khong co ten doi xuong -> giu ten, chi guong vi tri.
 */
export function mirrorConstraint(constraint, plane = 'YZ') {
  if (!constraint || typeof constraint !== 'object') {
    throw new Error('mirrorConstraint: constraint phải là object');
  }
  planeOf(plane);
  const out = deepCopy(constraint);
  for (const key of ['source', 'target', 'bone', 'effector', 'root', 'mid', 'end']) {
    if (typeof out[key] === 'string') {
      const { name: mirror } = mirrorBoneName(out[key]);
      if (mirror) out[key] = mirror;
    }
  }
  for (const key of ['targetPos', 'polePos', 'position', 'offset', 'pole']) {
    if (isVec3(out[key])) out[key] = mirrorPosition(out[key], plane);
  }
  return out;
}

/** mirrorConstraints(list, plane='YZ') => mang constraint moi da guong. */
export function mirrorConstraints(list, plane = 'YZ') {
  if (!Array.isArray(list)) throw new Error('mirrorConstraints: list phải là mảng constraint');
  return list.map((c) => mirrorConstraint(c, plane));
}

/**
 * mirrorIkChain(chain, plane='YZ') => chain moi da guong:
 *   {name?, root, mid, end, effector?, pole?, polePos?, target?, targetPos?}
 * Ten xuong doi sang doi xuong; pole/target position dao theo mat phang;
 * ten chain doi _L<->_R neu co.
 */
export function mirrorIkChain(chain, plane = 'YZ') {
  if (!chain || typeof chain !== 'object') throw new Error('mirrorIkChain: chain phải là object');
  planeOf(plane);
  const out = deepCopy(chain);
  for (const key of ['root', 'mid', 'end', 'effector']) {
    if (typeof out[key] === 'string') {
      const { name: mirror } = mirrorBoneName(out[key]);
      if (mirror) out[key] = mirror;
    }
  }
  if (typeof out.name === 'string') {
    const { name: mirror } = mirrorBoneName(out.name);
    if (mirror) out.name = mirror;
  }
  for (const key of ['polePos', 'targetPos', 'pole', 'target']) {
    if (isVec3(out[key])) out[key] = mirrorPosition(out[key], plane);
  }
  if (typeof out.pole === 'string') {
    const { name: mirror } = mirrorBoneName(out.pole);
    if (mirror) out.pole = mirror;
  }
  return out;
}

// --- Tich hop shape + IK/FK blend ------------------------------------------------

/**
 * mirrorShape(shape, plane='YZ') => shape moi da guong.
 * size giu nguyen (kich thuoc doi xung); rotationDeg guong qua mat phang
 * (cung phep M' = S*M*S nhu xoay pose); color/opacity/visible giu nguyen.
 * Shape khong hop le -> throw.
 */
export function mirrorShape(shape, plane = 'YZ') {
  if (!shape || typeof shape !== 'object' || typeof shape.type !== 'string') {
    throw new Error('mirrorShape: shape phải là object shape {type, ...}');
  }
  planeOf(plane);
  const out = deepCopy(shape);
  if (isVec3(shape.rotationDeg)) out.rotationDeg = mirrorEulerDeg(shape.rotationDeg, plane);
  if (isVec3(shape.offset)) out.offset = mirrorPosition(shape.offset, plane);
  return out;
}

/**
 * mirrorShapes(shapes, plane='YZ') => {shapes, mirrored:[ten...]}
 * shapes: map {boneName: shape} (module 87). Ten xuong doi sang doi xuong;
 * shape guong theo; xuong giua giu ten, chi guong shape.
 */
export function mirrorShapes(shapes, plane = 'YZ') {
  if (!shapes || typeof shapes !== 'object' || Array.isArray(shapes)) {
    throw new Error('mirrorShapes: shapes phải là object {boneName: shape}');
  }
  const out = {};
  const mirrored = [];
  for (const [bone, shape] of Object.entries(shapes)) {
    const { name: mirror } = mirrorBoneName(bone);
    const target = mirror ?? bone;
    out[target] = mirrorShape(shape, plane);
    mirrored.push(bone);
  }
  return { shapes: out, mirrored };
}

/**
 * verifyBlendPreserved(before, after) => {preserved, maxDelta, details}
 * before/after: map {chainName: blendWeight 0..1} hoac {chainName: {ik, fk}}
 * (quy uoc module 10/68: blend weight IK/FK). Mirror KHONG duoc doi blend
 * weight — chi doi ten chain neu chain co doi xuong (vd 'arm_L' -> 'arm_R').
 * Tra preserved=true neu moi weight sau mirror (doi ten chain neu can)
 * khop truoc mirror trong 1e-9; details liet ke tung chain + delta.
 */
export function verifyBlendPreserved(before, after) {
  if (!before || typeof before !== 'object' || !after || typeof after !== 'object') {
    throw new Error('verifyBlendPreserved: before/after phải là object {chain: weight}');
  }
  const details = [];
  let maxDelta = 0;
  for (const [chain, weight] of Object.entries(before)) {
    const { name: mirror } = mirrorBoneName(chain);
    const afterKey = mirror && after[mirror] !== undefined ? mirror : chain;
    const afterWeight = after[afterKey];
    const wBefore = typeof weight === 'object' ? (weight.ik ?? weight.blend ?? 0) : weight;
    const wAfter = typeof afterWeight === 'object' ? (afterWeight.ik ?? afterWeight.blend ?? 0) : afterWeight;
    if (afterWeight === undefined) {
      details.push({ chain, afterChain: afterKey, delta: null, ok: false, reason: `không có blend weight sau mirror cho chain '${afterKey}'` });
      maxDelta = Infinity;
      continue;
    }
    const delta = Math.abs(wBefore - wAfter);
    maxDelta = Math.max(maxDelta, delta);
    details.push({ chain, afterChain: afterKey, delta: round6(delta), ok: delta <= 1e-9 });
  }
  return { preserved: details.every((d) => d.ok), maxDelta: round6(maxDelta), details };
}
