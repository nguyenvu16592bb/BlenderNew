// 19-retarget.js — RIGA 2.0 (nhóm D)
// Retarget clip / pose thuần giữa các body plan (human / quadruped / monster /
// chibi / reptile / spider). KHÔNG import three, KHÔNG dùng DOM, KHÔNG side-effect.
// Làm gì: buildBoneMap (map xương theo tên + alias + fallback theo vai trò),
// retargetClip (đổi tên track + scale biên độ theo tỉ lệ xương/chiều cao),
// checkLeftRight (phát hiện đảo L/R), retargetPose.
// Giới hạn thật:
// - Map theo tên/alias nên chỉ đúng khi profile đích dùng tên theo CONTRACT hoặc
//   tên biến thể đã liệt kê trong ALIASES; tên lạ hoàn toàn sẽ rơi vào unmapped.
// - shoulder_L/R khi đích không có xương vai (quadruped thật) được ghi vào
//   absorbedSrc (vai trò gộp vào chuỗi tay đã map sang chân trước), không tính
//   vào unmapped core; track shoulder trong clip retarget vẫn bị bỏ (dropped).
// - Scale biên độ rotation là phép xấp xỉ (góc * tỉ lệ dài xương, kẹp 0.5..2),
//   KHÔNG phải retarget động học thật (không giải IK, không giữ tiếp xúc đất).
// - Clip procedural sau retarget vẫn ghi procedural: true — KHÔNG gọi là mocap.

const CLAMP_MIN = 0.5;
const CLAMP_MAX = 2.0;

export const CORE_BONES = Object.freeze([
  'hips', 'spine', 'chest', 'neck', 'head',
  'shoulder_L', 'upperArm_L', 'lowerArm_L', 'hand_L',
  'shoulder_R', 'upperArm_R', 'lowerArm_R', 'hand_R',
  'upperLeg_L', 'lowerLeg_L', 'foot_L',
  'upperLeg_R', 'lowerLeg_R', 'foot_R',
]);

// Tên chuẩn (canonical) -> các dạng tên đã chuẩn hoá (lowercase, bỏ ký tự lạ)
// được chấp nhận là cùng một xương. Bao gồm cả tên chân trước/sau của
// quadruped (map vào tay/chân human) và chân spider thật 06
// (leg_FL/ML/BL + _mid/_tip; FL = chân chính, map vào chân human).
const ALIASES = {
  hips: ['hips', 'pelvis', 'root', 'hip', 'bip01pelvis', 'bip01', 'hipscenter', 'body', 'abdomen', 'skeletontorsojoint1'],
  spine: ['spine', 'spine1', 'spine01', 'back', 'torso', 'torso1', 'torso2', 'spine02', 'skeletontorsojoint2'],
  chest: ['chest', 'spine2', 'spine3', 'upperchest', 'torsoupper', 'ribcage', 'torsojoint3'],
  neck: ['neck', 'neck1', 'skeletonneckjoint1'],
  head: ['head', 'skull', 'skeletonneckjoint2'],
  jaw: ['jaw', 'mouth', 'chin'],
  shoulder_L: ['shoulderl', 'shoulderleft', 'claviclel', 'clavicleleft', 'collarl', 'skeletonarmjointl4'],
  shoulder_R: ['shoulderr', 'shoulderright', 'clavicler', 'clavicleright', 'collarr', 'skeletonarmjointr', 'skeletonarmjointr4'],
  upperArm_L: ['upperarml', 'upperarmleft', 'armupperl', 'upperlegfrontl',
    'frontupperlegl', 'upperforelegl', 'forelegupperl', 'frontlegupperl',
    'upperleg1l', 'leg1upperl', 'armfrontl', 'forearmupperl', 'skeletonarmjointl3'],
  upperArm_R: ['upperarmr', 'upperarmright', 'armupperr', 'upperlegfrontr',
    'frontupperlegr', 'upperforelegr', 'forelegupperr', 'frontlegupperr',
    'upperleg1r', 'leg1upperr', 'armfrontr', 'forearmupperr', 'skeletonarmjointr2'],
  lowerArm_L: ['lowerarml', 'lowerarmleft', 'armlowerl', 'lowerlegfrontl',
    'frontlowerlegl', 'lowerforelegl', 'foreleglowerl', 'frontleglowerl',
    'lowerleg1l', 'leg1lowerl', 'skeletonarmjointl2'],
  lowerArm_R: ['lowerarmr', 'lowerarmright', 'armlowerr', 'lowerlegfrontr',
    'frontlowerlegr', 'lowerforelegr', 'foreleglowerr', 'frontleglowerr',
    'lowerleg1r', 'leg1lowerr', 'skeletonarmjointr3'],
  hand_L: ['handl', 'handleft', 'wristl', 'footfrontl', 'forefootl', 'frontfootl',
    'frontpawl', 'foot1l', 'pawfrontl'],
  hand_R: ['handr', 'handright', 'wristr', 'footfrontr', 'forefootr', 'frontfootr',
    'frontpawr', 'foot1r', 'pawfrontr'],
  upperLeg_L: ['upperlegl', 'upperlegleft', 'legupperl', 'upperleghindl',
    'hindupperlegl', 'upperhindlegl', 'thighl', 'upperleg2l',
    'legfl', 'legml', 'legbl', 'legjointl1'],
  upperLeg_R: ['upperlegr', 'upperlegright', 'legupperr', 'upperleghindr',
    'hindupperlegr', 'upperhindlegr', 'thighr', 'upperleg2r',
    'legfr', 'legmr', 'legbr', 'legjointr1'],
  lowerLeg_L: ['lowerlegl', 'lowerlegleft', 'leglowerl', 'lowerleghindl',
    'hindlowerlegl', 'lowerhindlegl', 'shinl', 'lowerleg2l',
    'frontlowerlegl', 'legflmid', 'legmlmid', 'legblmid', 'legjointl2'],
  lowerLeg_R: ['lowerlegr', 'lowerlegright', 'leglowerr', 'lowerleghindr',
    'hindlowerlegr', 'lowerhindlegr', 'shinr', 'lowerleg2r',
    'frontlowerlegr', 'legfrmid', 'legmrmid', 'legbrmid', 'legjointr2'],
  foot_L: ['footl', 'footleft', 'anklel', 'foothindl', 'hindfootl', 'hindpawl',
    'foot2l', 'pawhindl', 'legfltip', 'legmltip', 'legbltip', 'legjointl3'],
  foot_R: ['footr', 'footright', 'ankler', 'foothindr', 'hindfootr', 'hindpawr',
    'foot2r', 'pawhindr', 'legfrtip', 'legmrtip', 'legbrtip', 'legjointr3'],
  toe_L: ['toel', 'toeleft', 'toesl', 'legjointl5'],
  toe_R: ['toer', 'toeright', 'toesr', 'legjointr5'],
  tail_1: ['tail1', 'tail01', 'tailbase', 'taila'],
  tail_2: ['tail2', 'tail02', 'tailmid', 'tailb'],
  tail_3: ['tail3', 'tail03', 'tailtip', 'tailc'],
  tail_4: ['tail4', 'tail04', 'taild'],
  tail_5: ['tail5', 'tail05', 'taile'],
  wing_L: ['wingl', 'wingleft'],
  wing_R: ['wingr', 'wingright'],
  horn_L: ['hornl', 'hornleft', 'antlerl'],
  horn_R: ['hornr', 'hornright', 'antlerr'],
  ear_L: ['earl', 'earleft'],
  ear_R: ['earr', 'earright'],
};

export const CANONICAL_BONES = Object.freeze(Object.keys(ALIASES));

const VARIANT_TO_CANONICAL = new Map();
for (const [canon, variants] of Object.entries(ALIASES)) {
  VARIANT_TO_CANONICAL.set(canon.toLowerCase().replace(/[^a-z0-9]/g, ''), canon);
  for (const v of variants) VARIANT_TO_CANONICAL.set(v, canon);
}

export function normalizeBoneName(name) {
  return String(name ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

// Tên chuẩn của một xương, hoặc null nếu không nhận ra.
export function canonicalBoneName(name) {
  return VARIANT_TO_CANONICAL.get(normalizeBoneName(name)) ?? null;
}

function sideOf(name) {
  const s = String(name ?? '');
  // Chỉ nhận phía khi có dấu hiệu rõ: hậu tố _L/_R, -L/-R, Left/Right,
  // hoặc chữ hoa L/R cuối camelCase (upperArmL). Tên thường kết thúc bằng
  // 'l'/'r' thường (tail, skull, shoulder) KHÔNG được tính là phía.
  if (/(?:_|-| )(L|Left)$/i.test(s) || /Left$/i.test(s)) return 'L';
  if (/(?:_|-| )(R|Right)$/i.test(s) || /Right$/i.test(s)) return 'R';
  if (/[a-z]L$/.test(s)) return 'L';
  if (/[a-z]R$/.test(s)) return 'R';
  return 'C';
}

// Tách tên thành token (camelCase / _ / - / số) để chấm điểm fallback.
function tokensOf(name) {
  return String(name)
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function clampScale(v) {
  if (!Number.isFinite(v) || v <= 0) return 1;
  return Math.min(CLAMP_MAX, Math.max(CLAMP_MIN, v));
}

function profileBones(profile) {
  if (!profile) return [];
  const raw = Array.isArray(profile) ? profile : (profile.bones ?? []);
  return raw.map((b) => (typeof b === 'string'
    ? { name: b, lengthM: null }
    : { name: b.name, lengthM: (typeof b.lengthM === 'number' ? b.lengthM : null) }));
}

function heightOf(profile) {
  if (!profile || typeof profile !== 'object') return null;
  return (typeof profile.heightM === 'number' && profile.heightM > 0) ? profile.heightM : null;
}

// buildBoneMap(sourceProfile, targetProfile) => {map, unmappedSrc, unmappedDst,
//   scale, scales, coreUnmappedSrc, coreUnmappedDst, sourceId, targetId}
// map: {srcName: dstName}. scale: tỉ lệ chiều cao dst/src (kẹp 0.5..2).
// scales: {srcName: tỉ lệ dài xương dst/src (kẹp 0.5..2), fallback = scale}.
export function buildBoneMap(sourceProfile, targetProfile) {
  const srcBones = profileBones(sourceProfile);
  const dstBones = profileBones(targetProfile);
  const srcH = heightOf(sourceProfile);
  const dstH = heightOf(targetProfile);
  const heightScale = clampScale((dstH ?? srcH ?? 1) / (srcH ?? dstH ?? 1));

  const dstByCanon = new Map(); // canonical -> dst bone (ưu tiên tên khớp y hệt)
  const dstByNorm = new Map();
  for (const d of dstBones) {
    dstByNorm.set(normalizeBoneName(d.name), d);
    const canon = canonicalBoneName(d.name);
    if (canon && !dstByCanon.has(canon)) dstByCanon.set(canon, d);
  }
  const usedDst = new Set();
  const map = {};
  const scales = {};
  const unmappedSrc = [];

  for (const s of srcBones) {
    const sNorm = normalizeBoneName(s.name);
    let dst = null;
    // 1. Tên khớp y hệt (sau chuẩn hoá).
    if (dstByNorm.has(sNorm) && !usedDst.has(dstByNorm.get(sNorm).name)) {
      dst = dstByNorm.get(sNorm);
    }
    // 2. Cùng canonical (alias, vd upperArm_L <- upperLegFront_L).
    if (!dst) {
      const canon = canonicalBoneName(s.name);
      if (canon && dstByCanon.has(canon) && !usedDst.has(dstByCanon.get(canon).name)) {
        dst = dstByCanon.get(canon);
      }
    }
    // 3. Fallback chấm điểm token: cùng phía (L/R/C) + nhiều token chung nhất.
    if (!dst) {
      const sTok = new Set(tokensOf(s.name));
      const sSide = sideOf(s.name);
      let best = null;
      let bestScore = 0;
      for (const d of dstBones) {
        if (usedDst.has(d.name)) continue;
        if (sideOf(d.name) !== sSide) continue;
        const dTok = tokensOf(d.name);
        let score = 0;
        for (const t of dTok) if (sTok.has(t)) score += 1;
        // Ưu tiên khớp đúng "tầng" xương: upper/lower/hand/foot/shoulder.
        const seg = ['upper', 'lower', 'hand', 'foot', 'shoulder', 'toe'];
        for (const k of seg) if (sTok.has(k) && dTok.includes(k)) score += 1;
        if (score > bestScore) { bestScore = score; best = d; }
      }
      if (best && bestScore >= 2) dst = best;
    }
    if (dst) {
      map[s.name] = dst.name;
      usedDst.add(dst.name);
      const lenScale = (s.lengthM && dst.lengthM)
        ? clampScale(dst.lengthM / s.lengthM) : heightScale;
      scales[s.name] = lenScale;
    } else {
      unmappedSrc.push(s.name);
      scales[s.name] = heightScale;
    }
  }

  const unmappedDst = dstBones.filter((d) => !usedDst.has(d.name)).map((d) => d.name);
  // Xương "absorbed": nguồn không có đích tương ứng nhưng vai trò của nó đã
  // gộp vào xương con (vd shoulder_L của human khi đích là quadruped — profile
  // quadruped thật không có xương vai, chuỗi tay đã map đủ sang chân trước).
  // Absorbed KHÔNG tính vào unmapped core, nhưng vẫn liệt kê riêng để rõ.
  const ABSORBED_CHILD = { shoulder_L: 'upperArm_L', shoulder_R: 'upperArm_R' };
  const absorbedSrc = [];
  for (const [shoulder, child] of Object.entries(ABSORBED_CHILD)) {
    if (unmappedSrc.includes(shoulder) && map[child]) {
      absorbedSrc.push(shoulder);
      unmappedSrc.splice(unmappedSrc.indexOf(shoulder), 1);
    }
  }
  const absorbedSet = new Set(absorbedSrc.map((n) => canonicalBoneName(n)).filter(Boolean));
  const srcCanon = new Set(srcBones.map((b) => canonicalBoneName(b.name)).filter(Boolean));
  const dstCanon = new Set(dstBones.map((b) => canonicalBoneName(b.name)).filter(Boolean));
  const mappedCanon = new Set(
    Object.keys(map).map((s) => canonicalBoneName(s)).filter(Boolean));
  const coreUnmappedSrc = CORE_BONES.filter(
    (c) => srcCanon.has(c) && !mappedCanon.has(c) && !absorbedSet.has(c));
  const coreUnmappedDst = CORE_BONES.filter(
    (c) => dstCanon.has(c) && ![...mappedCanon].includes(c)
      && !Object.values(map).some((d) => canonicalBoneName(d) === c));

  return {
    map,
    unmappedSrc,
    unmappedDst,
    absorbedSrc,
    scale: heightScale,
    scales,
    coreUnmappedSrc,
    coreUnmappedDst,
    sourceId: sourceProfile?.id ?? null,
    targetId: targetProfile?.id ?? null,
  };
}

// checkLeftRight(map) => {swapped: [{src, dst, expectedSide, actualSide}], ok}
// map: kết quả buildBoneMap hoặc object {srcName: dstName} thuần.
export function checkLeftRight(map) {
  const plain = (map && map.map) ? map.map : (map ?? {});
  const swapped = [];
  for (const [src, dst] of Object.entries(plain)) {
    const sSide = sideOf(src);
    const dSide = sideOf(dst);
    if (sSide !== 'C' && dSide !== 'C' && sSide !== dSide) {
      swapped.push({ src, dst, expectedSide: sSide, actualSide: dSide });
    }
  }
  return { swapped, ok: swapped.length === 0 };
}

// retargetClip(clip, sourceProfile, targetProfile) => clip thuần theo tên xương đích.
// rotationsDeg nhân với tỉ lệ dài xương từng xương (kẹp 0.5..2); positions (root
// motion, nếu có) nhân với tỉ lệ chiều cao. Track nguồn không map được bị bỏ
// và liệt kê ở out.retarget.dropped.
export function retargetClip(clip, sourceProfile, targetProfile) {
  if (!clip || typeof clip !== 'object') throw new Error('retargetClip: clip thiếu.');
  const built = buildBoneMap(sourceProfile, targetProfile);
  const tracks = {};
  const dropped = [];
  for (const [srcName, track] of Object.entries(clip.tracks ?? {})) {
    const dstName = built.map[srcName];
    if (!dstName) { dropped.push(srcName); continue; }
    const s = built.scales[srcName] ?? built.scale;
    const next = { times: [...(track.times ?? [])] };
    if (Array.isArray(track.rotationsDeg)) {
      next.rotationsDeg = track.rotationsDeg.map(
        (e) => (Array.isArray(e) ? e.map((v) => v * s) : e));
    }
    if (Array.isArray(track.positions)) {
      next.positions = track.positions.map(
        (p) => (Array.isArray(p) ? p.map((v) => v * built.scale) : p));
    }
    tracks[dstName] = next;
  }
  return {
    name: clip.name ?? 'Retargeted',
    duration: clip.duration ?? 0,
    fps: clip.fps ?? 30,
    procedural: true,
    tracks,
    retarget: {
      from: built.sourceId,
      to: built.targetId,
      scale: built.scale,
      dropped,
      unmappedDst: built.unmappedDst,
    },
  };
}

// retargetPose(pose, map, scale) => pose mới theo tên xương đích.
// pose: {boneName: {rotDeg: [rx,ry,rz], pos: [x,y,z]}}.
// map: kết quả buildBoneMap hoặc object {src: dst}. scale: số hoặc {src: tỉ lệ};
// nếu bỏ qua và map là kết quả buildBoneMap thì dùng map.scales.
export function retargetPose(pose, map, scale) {
  const plain = (map && map.map) ? map.map : (map ?? {});
  if (scale === undefined && map && typeof map.scales === 'object') scale = map.scales;
  const out = {};
  for (const [srcName, joint] of Object.entries(pose ?? {})) {
    const dstName = plain[srcName];
    if (!dstName) continue;
    const s = (scale && typeof scale === 'object')
      ? (scale[srcName] ?? scale.scale ?? 1) : (scale ?? 1);
    const next = {};
    if (Array.isArray(joint.rotDeg)) next.rotDeg = joint.rotDeg.map((v) => v * s);
    if (Array.isArray(joint.pos)) next.pos = joint.pos.map((v) => v * s);
    out[dstName] = next;
  }
  return out;
}
