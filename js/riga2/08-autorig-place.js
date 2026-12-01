// 08-autorig-place.js — RIGA 2.0 (nhom B)
// Lam gi: dat xuong (placeBones) tu landmark THAT do o 07 — khop vai = goc tay,
//   khuyu = giua doan tay + huong gap theo hinge, co tay = goc ban tay,
//   hong/goi/co chan tuong tu; chuan hoa chieu cao ve profile.heightM
//   (scale dong deu); autoRig = measure + place mot buoc.
// Gioi han:
//   - KHONG xu ly mesh that: chi nhan bounding box / landmark (07), khong
//     vertices, khong skin/weight. Vi tri xuong chi chinh xac bang landmark.
//   - Xuong khong co landmark (duoi, canh, sung, tai...) lay vi tri profile
//     goc, scale ve chieu cao chuan, va ghi warning — khong doan mo.
//   - Huong gap (hinge) chi ghi nhan tu profile.hinge / bone.hingeAxis;
//     file nay khong tu tinh truc gap tu mesh.
//   - Don vi met, do; Y len, goc dat y=0. ES module, khong DOM, khong three.
import { measureLandmarks, suggestBonePositions, BONE_LANDMARK_MAP } from './07-measure-landmarks.js';

// Xuong nao lay tu landmark nao (de bao cao warning chinh xac).
function boneSource(boneName, landmarks) {
  const dict = landmarks && landmarks.landmarks ? landmarks.landmarks : landmarks;
  const lmName = BONE_LANDMARK_MAP[boneName];
  if (lmName && dict && dict[lmName]) {
    const e = dict[lmName];
    return { landmark: lmName, confidence: Array.isArray(e) ? null : e.confidence ?? null };
  }
  return null;
}

// Tam scale: lay tu hipsCenter (x,z) neu co, khong thi (0,0).
function scaleCenter(landmarks) {
  const dict = landmarks && landmarks.landmarks ? landmarks.landmarks : landmarks;
  const hip = dict && dict.hipsCenter;
  const pos = hip ? (Array.isArray(hip) ? hip : hip.pos) : null;
  if (pos) return [pos[0], pos[2]];
  if (landmarks && typeof landmarks.centerX === 'number') return [landmarks.centerX, landmarks.centerZ ?? 0];
  return [0, 0];
}

/**
 * placeBones(profile, landmarks, opts={}) =>
 *   {bones:[{name,parent,pos,rollDeg,lengthM}], warnings[], scale}
 * landmarks: ket qua measureLandmarks() hoac dict tran {name:{pos}|[x,y,z]}.
 * opts: {scaleToProfile: true} — chuan hoa chieu cao ve profile.heightM.
 *   scale = profile.heightM / heightM_do_duoc (1 neu khong biet chieu cao do).
 *   Scale dong deu quanh tam (hipsCenter.x, 0, hipsCenter.z).
 */
export function placeBones(profile, landmarks, opts = {}) {
  if (!profile || !Array.isArray(profile.bones)) {
    throw new Error('placeBones: profile can co bones[]');
  }
  const scaleToProfile = opts.scaleToProfile !== false;
  const measuredH = landmarks && typeof landmarks.heightM === 'number' ? landmarks.heightM : null;
  const scale = scaleToProfile && measuredH && profile.heightM ? profile.heightM / measuredH : 1;
  const [scx, scz] = scaleCenter(landmarks);
  const warnings = [];
  if (measuredH) {
    if (Math.abs(scale - 1) > 0.001) {
      warnings.push(`chuan hoa chieu cao: do duoc ${measuredH.toFixed(3)} m -> profile ${profile.heightM} m (scale ${scale.toFixed(4)})`);
    }
  } else {
    warnings.push('khong biet chieu cao do duoc (landmarks khong co heightM) — khong scale, dung vi tri landmark nhu cu');
  }

  const suggested = suggestBonePositions(profile, landmarks);
  const bones = profile.bones.map((bone) => {
    const src = boneSource(bone.name, landmarks);
    let pos = suggested[bone.name] ? [...suggested[bone.name]] : [...(bone.pos || [0, 0, 0])];
    if (src) {
      // Vi tri tu landmark (o ti le do) -> scale ve chieu cao profile.
      pos = [
        scx + (pos[0] - scx) * scale,
        pos[1] * scale, // goc dat y=0 nen scale truc tiep truc Y
        scz + (pos[2] - scz) * scale,
      ];
      if (src.confidence !== null && src.confidence < 0.7) {
        warnings.push(`xuong '${bone.name}': landmark '${src.landmark}' confidence thap (${src.confidence.toFixed(2)}) — vi tri uoc luong`);
      }
    } else {
      warnings.push(`xuong '${bone.name}': khong co landmark — dung vi tri profile goc`);
      // Vi tri profile von o chieu cao chuan: khong scale them.
    }
    // Roll: giu roll profile; khuyu/goi/co tay/co chan la hinge -> roll 0
    // tru khi profile ghi ro roll khac (ton trong profile).
    const rollDeg = Number.isFinite(bone.rollDeg) ? bone.rollDeg : 0;
    return {
      name: bone.name,
      parent: bone.parent ?? null,
      pos,
      rollDeg,
      lengthM: Number.isFinite(bone.lengthM) ? bone.lengthM : 0,
      hingeAxis: bone.hingeAxis ?? null,
    };
  });

  return { bones, warnings, scale };
}

/**
 * autoRig(profile, meshBounds) = measure + place mot buoc.
 * Tra {bones, warnings, scale, measurements} (measurements la ket qua
 * day du cua measureLandmarks: heightM, landmarks, warnings do luong).
 */
export function autoRig(profile, meshBounds) {
  const measurements = measureLandmarks(meshBounds);
  const placed = placeBones(profile, measurements);
  return {
    bones: placed.bones,
    warnings: [...measurements.warnings, ...placed.warnings],
    scale: placed.scale,
    measurements,
  };
}
