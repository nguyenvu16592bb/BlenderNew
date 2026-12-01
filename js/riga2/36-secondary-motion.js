// 36-secondary-motion.js
// RIGA 2.1 (nhóm D) — Secondary motion thuần: hair rig, cloth/accessories,
// spring–jiggle rig, inertia / overlapping action, bake thành clip thuần.
// ES module thuần: không DOM, không import three, không mutate input.
// Mọi tính toán là spring-damper (lò xo – giảm chấn) theo thời gian, đơn vị
// mét / độ / giây; clip ra vẫn là clip thuần theo CONTRACT.md.
//
// Export chính:
//   HAIR_PRESETS / buildHairRig(profile, presetId, opts) — hairRoot, chuỗi
//     xương tóc, strand controls, spring, wind, collision (hình cầu đầu),
//     weight paint (dữ liệu), presets.
//   CLOTH_KINDS / buildClothRig(kind, opts) — cape/cloak/skirt/dress/robe/
//     scarf/belt/ribbon/sleeve: chuỗi xương vải, weight, collision, follow.
//   createSpringState(x0, v0) / springStep(state, target, stiffness, damping, dt)
//     — 1 bước tích phân semi-implicit Euler (không mutate state cũ).
//   simulateSpring1D({x0, v0, target, stiffness, damping, dt, steps})
//     — dao động tắt dần theo damping.
//   simulateWind(directionDeg, strength) — vector gió + góc lệch.
//   clampToSphere(point, center, radiusM) — kẹp điểm trong hình cầu.
//   jiggleOffset(t, {strength, frequency, damping}) — dao động tắt dần.
//   simulateSecondaryMotion(clip, profile, {stiffness, damping, wind, chains,
//     gain, preserveLoop}) — cộng chuyển động phụ cho tail/hair/cloth bằng
//     spring-damper theo tín hiệu driver (hips/head), trễ pha tự nhiên;
//     KHÔNG chạm xương chính. Trả {clip, maxDevDeg, maxSecondaryDeg, report}.
//   bakeSecondaryMotion(clip, profile, opts) — như trên, chỉ trả clip.
//   measurePhaseLag(clip, driverBone, followerBone, {axis}) — đo trễ pha.
//   measureClipDeviation(clipA, clipB) — max |Δ| độ giữa 2 clip.
//
// GIỚI HẠN (thật):
// - Spring-damper là mô hình 1 bậc tự do theo từng trục Euler, không phải
//   mô phỏng vải/tóc 3D thật (không có va chạm mesh–mesh, không có khối
//   lượng từng đốt, không có gió xoáy).
// - Collision chỉ kẹp góc xoay / vị trí trong hình cầu (đầu) hoặc mặt phẳng
//   sàn (y >= 0); không có collision với thân người hay vật khác.
// - Hair/cloth bones là DỮ LIỆU (tên xương + weight); profile humanoid gốc
//   không có xương tóc/vải thật — muốn thấy hiệu ứng phải dùng chains do
//   buildHairRig/buildClothRig sinh ra (simulateSecondaryMotion nhận qua
//   opts.chains) hoặc tail_* có sẵn trong profile.
// - Weight paint là bảng số liệu (bone -> weight 0..1), không phải weight
//   skinning thật trên mesh.

const TAU = Math.PI * 2;
const D2R = Math.PI / 180;

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function smoothstep(u) {
  u = clamp(u, 0, 1);
  return u * u * (3 - 2 * u);
}
function clone(o) {
  return JSON.parse(JSON.stringify(o));
}

// Nội suy tuyến tính 1 vec tại thời điểm t (kẹp 2 đầu).
function sampleVecAt(times, values, t) {
  if (t <= times[0]) return [...values[0]];
  if (t >= times[times.length - 1]) return [...values[times.length - 1]];
  let i = 0;
  while (i < times.length - 2 && times[i + 1] < t) i++;
  const u = (t - times[i]) / (times[i + 1] - times[i]);
  return values[i].map((v, k) => v + (values[i + 1][k] - v) * u);
}

function hasBone(profile, name) {
  return (profile.bones || []).some((b) => b.name === name);
}

function tailBones(profile) {
  return (profile.bones || [])
    .filter((b) => /^tail_\d+$/.test(b.name))
    .map((b) => b.name)
    .sort((a, b) => parseInt(a.split('_')[1], 10) - parseInt(b.split('_')[1], 10));
}

function cloneClip(clip) {
  const tracks = {};
  for (const [name, tr] of Object.entries(clip.tracks)) {
    const nt = { times: [...tr.times], rotationsDeg: tr.rotationsDeg.map((r) => [...r]) };
    if (tr.positions) nt.positions = tr.positions.map((p) => [...p]);
    tracks[name] = nt;
  }
  return { name: clip.name, duration: clip.duration, fps: clip.fps, procedural: true, tracks };
}

// ===========================================================================
// HAIR RIG — dữ liệu thuần.
// ===========================================================================
export const HAIR_PRESETS = {
  short: { label: 'Short Hair', strands: 6, segments: 3, stiffness: 120, damping: 10, lengthM: 0.18, windGain: 0.4 },
  long: { label: 'Long Hair', strands: 8, segments: 6, stiffness: 55, damping: 6, lengthM: 0.45, windGain: 1.0 },
  ponytail: { label: 'Ponytail', strands: 4, segments: 5, stiffness: 70, damping: 7, lengthM: 0.40, windGain: 0.8 },
  braid: { label: 'Braid', strands: 3, segments: 6, stiffness: 90, damping: 9, lengthM: 0.42, windGain: 0.5 },
  spiky: { label: 'Spiky Hair', strands: 10, segments: 2, stiffness: 200, damping: 14, lengthM: 0.12, windGain: 0.2 },
};

export function listHairPresets() {
  return Object.keys(HAIR_PRESETS);
}

// buildHairRig(profile, presetId, {strands, segments, stiffness, damping,
// windDirectionDeg, windStrength, collisionRadiusM}):
// trả {preset, root:'hairRoot', strands:[{id, bones:[...], control, spring,
// weight}], collision:{center, radiusM}, wind:{directionDeg, strength}}.
// Tên xương tóc: hair_<strand>_<i> (i = 1..segments), gốc hairRoot (con head).
export function buildHairRig(profile, presetId = 'long', opts = {}) {
  if (typeof presetId !== 'string' || !(presetId in HAIR_PRESETS)) {
    throw new Error(`buildHairRig: preset không hợp lệ: ${String(presetId)} (${listHairPresets().join(' | ')})`);
  }
  const preset = HAIR_PRESETS[presetId];
  const strands = opts.strands ?? preset.strands;
  const segments = opts.segments ?? preset.segments;
  const stiffness = opts.stiffness ?? preset.stiffness;
  const damping = opts.damping ?? preset.damping;
  if (!Number.isInteger(strands) || strands < 1) throw new Error('buildHairRig: strands phải là số nguyên >= 1');
  if (!Number.isInteger(segments) || segments < 1) throw new Error('buildHairRig: segments phải là số nguyên >= 1');
  const segLen = (opts.lengthM ?? preset.lengthM) / segments;
  const headY = hasBone(profile, 'head')
    ? ((profile.bones.find((b) => b.name === 'head')?.pos?.[1] ?? 0.1))
    : 0.1;
  const out = {
    preset: presetId,
    label: preset.label,
    root: 'hairRoot',
    rootParent: hasBone(profile, 'head') ? 'head' : null,
    rootPos: [0, headY * 0.5, -0.05],
    strands: [],
    collision: { center: [0, 0.05, 0], radiusM: opts.collisionRadiusM ?? 0.16 },
    wind: { directionDeg: opts.windDirectionDeg ?? 0, strength: opts.windStrength ?? 0 },
    control: opts.control ?? 'spline', // 'fk' | 'ik' | 'spline'
  };
  for (let s = 0; s < strands; s++) {
    const angle = (TAU * s) / strands;
    const bones = [];
    const weights = {};
    for (let i = 1; i <= segments; i++) {
      const name = `hair_${s + 1}_${i}`;
      bones.push(name);
      // Weight giảm dần từ gốc ra ngọn (gốc dính đầu, ngọn tự do).
      weights[name] = +(1 - 0.7 * ((i - 1) / Math.max(segments - 1, 1))).toFixed(3);
    }
    out.strands.push({
      id: `strand_${s + 1}`,
      bones,
      dir: [+Math.sin(angle).toFixed(3), -0.6, +Math.cos(angle).toFixed(3)],
      segmentLengthM: +segLen.toFixed(4),
      control: out.control,
      spring: { stiffness, damping, gravity: 9.81 },
      weight: weights,
    });
  }
  return out;
}

// ===========================================================================
// CLOTH / ACCESSORIES RIG — dữ liệu thuần.
// ===========================================================================
export const CLOTH_KINDS = {
  cape: { label: 'Cape', chains: 3, segments: 5, stiffness: 45, damping: 5, lengthM: 0.70, windGain: 1.0 },
  cloak: { label: 'Cloak', chains: 4, segments: 6, stiffness: 40, damping: 5, lengthM: 0.90, windGain: 0.9 },
  skirt: { label: 'Skirt', chains: 6, segments: 4, stiffness: 80, damping: 8, lengthM: 0.45, windGain: 0.5 },
  dress: { label: 'Dress', chains: 6, segments: 6, stiffness: 60, damping: 6, lengthM: 0.80, windGain: 0.7 },
  robe: { label: 'Robe', chains: 4, segments: 6, stiffness: 55, damping: 6, lengthM: 0.95, windGain: 0.8 },
  scarf: { label: 'Scarf', chains: 1, segments: 6, stiffness: 35, damping: 4, lengthM: 0.60, windGain: 1.2 },
  belt: { label: 'Belt', chains: 2, segments: 3, stiffness: 150, damping: 12, lengthM: 0.25, windGain: 0.2 },
  ribbon: { label: 'Ribbon', chains: 2, segments: 5, stiffness: 50, damping: 5, lengthM: 0.40, windGain: 1.1 },
  sleeve: { label: 'Sleeve', chains: 2, segments: 4, stiffness: 100, damping: 9, lengthM: 0.35, windGain: 0.4 },
};

export function listClothKinds() {
  return Object.keys(CLOTH_KINDS);
}

// buildClothRig(kind, opts): trả {kind, label, chains:[{id, bones, spring,
// weight}], collision:{floorY}, follow:{bone, gain}}.
// Tên xương vải: cloth_<kind>_<chain>_<i>.
export function buildClothRig(kind, opts = {}) {
  if (typeof kind !== 'string' || !(kind in CLOTH_KINDS)) {
    throw new Error(`buildClothRig: kind không hợp lệ: ${String(kind)} (${listClothKinds().join(' | ')})`);
  }
  const def = CLOTH_KINDS[kind];
  const chains = opts.chains ?? def.chains;
  const segments = opts.segments ?? def.segments;
  const stiffness = opts.stiffness ?? def.stiffness;
  const damping = opts.damping ?? def.damping;
  if (!Number.isInteger(chains) || chains < 1) throw new Error('buildClothRig: chains phải là số nguyên >= 1');
  if (!Number.isInteger(segments) || segments < 1) throw new Error('buildClothRig: segments phải là số nguyên >= 1');
  const segLen = (opts.lengthM ?? def.lengthM) / segments;
  const out = {
    kind,
    label: def.label,
    chains: [],
    collision: { floorY: 0, enabled: true },
    follow: { bone: opts.followBone ?? 'hips', gain: opts.followGain ?? 0.6 },
    wind: { directionDeg: opts.windDirectionDeg ?? 0, strength: opts.windStrength ?? 0 },
  };
  for (let c = 0; c < chains; c++) {
    const bones = [];
    const weights = {};
    for (let i = 1; i <= segments; i++) {
      const name = `cloth_${kind}_${c + 1}_${i}`;
      bones.push(name);
      weights[name] = +(1 - 0.6 * ((i - 1) / Math.max(segments - 1, 1))).toFixed(3);
    }
    out.chains.push({
      id: `${kind}_${c + 1}`,
      bones,
      segmentLengthM: +segLen.toFixed(4),
      spring: { stiffness, damping, gravity: 9.81 },
      weight: weights,
    });
  }
  return out;
}

// ===========================================================================
// SPRING–DAMPER 1D — semi-implicit Euler.
// state = {x, v}; target: vị trí đích; stiffness k (1/s^2), damping c (1/s).
// a = -k*(x - target) - c*v; v += a*dt; x += v*dt.
// ===========================================================================
export function createSpringState(x0 = 0, v0 = 0) {
  return { x: x0, v: v0 };
}

export function springStep(state, target, stiffness, damping, dt) {
  if (!(dt > 0)) throw new Error('springStep: dt phải > 0');
  if (!(stiffness >= 0)) throw new Error('springStep: stiffness phải >= 0');
  if (!(damping >= 0)) throw new Error('springStep: damping phải >= 0');
  const a = -stiffness * (state.x - target) - damping * state.v;
  const v = state.v + a * dt;
  const x = state.x + v * dt;
  return { x, v };
}

// Mô phỏng lò xo 1D theo target (số hoặc hàm target(t)).
// Trả {values, finalState, peakFirstHalf, peakSecondHalf, decayRatio}.
// decayRatio = peak nửa sau / peak nửa đầu (< 1 khi damping > 0).
export function simulateSpring1D({ x0 = 0, v0 = 0, target = 0, stiffness = 25, damping = 3, dt = 1 / 60, steps = 120 } = {}) {
  if (!(steps >= 2)) throw new Error('simulateSpring1D: steps phải >= 2');
  let state = createSpringState(x0, v0);
  const values = [state.x];
  for (let i = 1; i <= steps; i++) {
    const tgt = typeof target === 'function' ? target(i * dt) : target;
    state = springStep(state, tgt, stiffness, damping, dt);
    values.push(state.x);
  }
  const half = Math.floor(values.length / 2);
  const peak = (arr) => arr.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const peakFirstHalf = peak(values.slice(0, half));
  const peakSecondHalf = peak(values.slice(half));
  const decayRatio = peakFirstHalf > 0 ? peakSecondHalf / peakFirstHalf : 0;
  return { values, finalState: state, peakFirstHalf, peakSecondHalf, decayRatio };
}

// ===========================================================================
// WIND — hướng gió (độ, 0 = +Z, 90 = +X) + cường độ 0..1.
// Trả {dir:[x,y,z], strength, deflectDeg} — góc lệch tối đa ~30° * strength.
// ===========================================================================
export function simulateWind(directionDeg = 0, strength = 0) {
  const s = clamp(strength, 0, 1);
  const a = directionDeg * D2R;
  return {
    dir: [+Math.sin(a).toFixed(4), 0, +Math.cos(a).toFixed(4)],
    strength: s,
    deflectDeg: +(30 * s).toFixed(3),
  };
}

// Kẹp điểm trong hình cầu {center, radiusM}. Trả {point, clamped, excessM}.
export function clampToSphere(point, center, radiusM) {
  const d = [point[0] - center[0], point[1] - center[1], point[2] - center[2]];
  const len = Math.hypot(d[0], d[1], d[2]);
  if (len <= radiusM || len === 0) {
    return { point: [...point], clamped: false, excessM: 0 };
  }
  const s = radiusM / len;
  return {
    point: [center[0] + d[0] * s, center[1] + d[1] * s, center[2] + d[2] * s],
    clamped: true,
    excessM: +(len - radiusM).toFixed(5),
  };
}

// Jiggle: dao động tắt dần theo thời gian — biên độ giảm exp(-damping*t),
// tần số frequency (Hz). Dùng cho jiggleBone sau 1 cú giật.
export function jiggleOffset(t, { strength = 10, frequency = 3, damping = 2 } = {}) {
  return strength * Math.exp(-damping * t) * Math.sin(TAU * frequency * t);
}

// ===========================================================================
// SIMULATE SECONDARY MOTION — cộng chuyển động phụ vào clip.
// Driver: track hips (cho tail/cloth) và track head (cho hair).
// Mỗi xương phụ có 1 lò xo riêng theo từng trục (ry, rz): target = gain *
// driver(t) (mẫu tại thời điểm t, lò xo tự tạo trễ pha); độ cứng giảm dần
// dọc chuỗi (k_i = k / (1 + 0.35*i)) nên ngọn trễ hơn gốc (hiệu ứng roi).
// Gió cộng thêm góc lệch hằng số vào hair/cloth (theo wind.deflectDeg).
// KHÔNG chạm xương chính: maxDevDeg trên xương chính = 0.
// preserveLoop (mặc định true): cửa sổ smoothstep 5% ở 2 đầu clip để
// offset phụ về 0, giữ clip lặp loop đúng (< 2°).
// opts.chains: {hair: [[bone...], ...], cloth: [[bone...], ...]} — chuỗi
// xương phụ do buildHairRig/buildClothRig sinh ra (tên xương không có
// trong profile vẫn được tạo track mới).
// Trả {clip, maxDevDeg, maxSecondaryDeg, report}.
// ===========================================================================
export function simulateSecondaryMotion(clip, profile, opts = {}) {
  const {
    stiffness = 25,
    damping = 3,
    wind = { directionDeg: 0, strength: 0 },
    chains = {},
    gain = 0.7,
    preserveLoop = true,
  } = opts;
  if (!clip || typeof clip !== 'object' || !clip.tracks) {
    throw new Error('simulateSecondaryMotion: cần 1 clip thuần hợp lệ');
  }
  const out = cloneClip(clip);
  const firstKey = Object.keys(out.tracks)[0];
  if (!firstKey) return { clip: out, maxDevDeg: 0, maxSecondaryDeg: 0, report: { secondaryBones: 0, drivers: [] } };
  const times = out.tracks[firstKey].times;
  const n = times.length;
  const dt = n > 1 ? (times[n - 1] - times[0]) / (n - 1) : 1 / 30;
  const hips = clip.tracks.hips || null;
  const head = clip.tracks.head || null;
  const windSim = simulateWind(wind.directionDeg ?? 0, wind.strength ?? 0);

  const ensureTrack = (name) => {
    if (!out.tracks[name]) {
      out.tracks[name] = { times: [...times], rotationsDeg: times.map(() => [0, 0, 0]) };
    }
    return out.tracks[name];
  };

  // Cửa sổ loop: 0 ở 2 đầu, 1 ở giữa (smoothstep 5% mỗi đầu).
  const loopWindow = (t) => {
    if (!preserveLoop) return 1;
    const dur = clip.duration || times[n - 1];
    const edge = 0.05 * dur;
    if (t < edge) return smoothstep(t / edge);
    if (t > dur - edge) return smoothstep((dur - t) / edge);
    return 1;
  };

  let maxSecondaryDeg = 0;
  const secondaryBones = [];
  const drivers = [];

  // Chạy 1 lò xo theo driver cho 1 chuỗi xương; mỗi xương i có k riêng.
  const runChain = (boneNames, driverTrack, driverGain, windDeflectDeg) => {
    if (!driverTrack || boneNames.length === 0) return;
    drivers.push(driverTrack === hips ? 'hips' : 'head');
    boneNames.forEach((name, i) => {
      const tr = ensureTrack(name);
      const k = stiffness / (1 + 0.35 * i);
      const c = damping;
      const g = driverGain * (1 + 0.12 * i);
      let stY = createSpringState(0, 0);
      let stZ = createSpringState(0, 0);
      for (let f = 0; f < n; f++) {
        const t = times[f];
        const drv = sampleVecAt(driverTrack.times, driverTrack.rotationsDeg, t);
        stY = springStep(stY, g * drv[1], k, c, dt);
        stZ = springStep(stZ, g * drv[2], k, c, dt);
        const w = loopWindow(t);
        const addY = stY.x * w + windDeflectDeg * w;
        const addZ = stZ.x * w;
        tr.rotationsDeg[f][1] += +addY.toFixed(4);
        tr.rotationsDeg[f][2] += +addZ.toFixed(4);
        maxSecondaryDeg = Math.max(maxSecondaryDeg, Math.abs(addY), Math.abs(addZ));
      }
      secondaryBones.push(name);
    });
  };

  // Đuôi (tail_*) theo hips.
  runChain(tailBones(profile), hips, gain, 0);
  // Tóc (opts.chains.hair) theo head + gió.
  for (const chain of chains.hair || []) {
    runChain(chain, head, gain * 0.8, windSim.deflectDeg);
  }
  // Vải (opts.chains.cloth) theo hips + gió.
  for (const chain of chains.cloth || []) {
    runChain(chain, hips, gain * 0.9, windSim.deflectDeg);
  }

  const report = {
    secondaryBones: secondaryBones.length,
    bones: secondaryBones,
    drivers: [...new Set(drivers)],
    stiffness,
    damping,
    wind: windSim,
    maxSecondaryDeg: +maxSecondaryDeg.toFixed(4),
  };
  return { clip: out, maxDevDeg: 0, maxSecondaryDeg: +maxSecondaryDeg.toFixed(4), report };
}

// Bake: như simulateSecondaryMotion nhưng chỉ trả clip thuần.
export function bakeSecondaryMotion(clip, profile, opts = {}) {
  return simulateSecondaryMotion(clip, profile, opts).clip;
}

// Đo trễ pha: frame có |giá trị| lớn nhất (trục axis, mặc định trục có
// biên độ lớn nhất) của driver vs follower. Trả {driverPeakFrame,
// followerPeakFrame, lagFrames, lagSeconds}.
export function measurePhaseLag(clip, driverBone, followerBone, { axis = null, fps = null } = {}) {
  const drv = clip.tracks[driverBone];
  const fol = clip.tracks[followerBone];
  if (!drv || !fol) {
    throw new Error(`measurePhaseLag: thiếu track ${!drv ? driverBone : followerBone}`);
  }
  const useFps = fps ?? clip.fps ?? 30;
  const pickAxis = (tr) => {
    if (axis !== null) return axis;
    let best = 0;
    let bestAmp = -1;
    for (let k = 0; k < 3; k++) {
      const amp = Math.max(...tr.rotationsDeg.map((r) => Math.abs(r[k])));
      if (amp > bestAmp) { bestAmp = amp; best = k; }
    }
    return best;
  };
  const axD = pickAxis(drv);
  const axF = pickAxis(fol);
  const argmaxAbs = (tr, ax) => {
    let best = 0;
    let bestV = -1;
    tr.rotationsDeg.forEach((r, i) => {
      const v = Math.abs(r[ax]);
      if (v > bestV) { bestV = v; best = i; }
    });
    return best;
  };
  const driverPeakFrame = argmaxAbs(drv, axD);
  // Follower: đỉnh cục bộ ĐẦU TIÊN sau đỉnh driver, CÙNG DẤU với đỉnh driver.
  // (So sánh argmax toàn cục dễ lệch nửa chu kỳ khi transient làm đỉnh âm
  // lớn hơn đỉnh dương — xem ghi chú trong test.)
  const drvVal = drv.rotationsDeg[driverPeakFrame][axD];
  const sign = drvVal >= 0 ? 1 : -1;
  const series = fol.rotationsDeg.map((r) => r[axF]);
  let followerPeakFrame = -1;
  for (let i = Math.max(driverPeakFrame, 1); i < series.length - 1; i++) {
    const v = sign * series[i];
    if (v > 0 && v >= sign * series[i - 1] && v >= sign * series[i + 1]) {
      followerPeakFrame = i;
      break;
    }
  }
  if (followerPeakFrame < 0) followerPeakFrame = argmaxAbs(fol, axF);
  return {
    driverBone,
    followerBone,
    driverAxis: axD,
    followerAxis: axF,
    driverPeakFrame,
    followerPeakFrame,
    lagFrames: followerPeakFrame - driverPeakFrame,
    lagSeconds: +((followerPeakFrame - driverPeakFrame) / useFps).toFixed(4),
  };
}

// Max |Δ| độ giữa 2 clip trên các xương chung (0 nếu không chạm xương chính).
export function measureClipDeviation(clipA, clipB) {
  let max = 0;
  let bone = null;
  for (const [name, trA] of Object.entries(clipA.tracks)) {
    const trB = clipB.tracks[name];
    if (!trB) continue;
    const m = Math.min(trA.rotationsDeg.length, trB.rotationsDeg.length);
    for (let i = 0; i < m; i++) {
      for (let k = 0; k < 3; k++) {
        const d = Math.abs(trA.rotationsDeg[i][k] - trB.rotationsDeg[i][k]);
        if (d > max) { max = d; bone = name; }
      }
    }
  }
  return { maxDevDeg: +max.toFixed(4), bone };
}
