// 17-clip-nonhuman.js
// RIGA 2.0 — Clip PROCEDURAL cho non-human: Waddle (chibi lắc hông) /
// ReptileSlither (bò sát uốn đuôi) / SpiderWalk (nhện 6 chân, tripod gait).
// Mọi clip tự sinh bằng sin/cos theo phase — KHÔNG phải mocap.
// ES module thuần: không DOM, không import three.
// Mỗi clip export buildXxxClip(profile, {fps}) + CLIPS + listClips,
// theo đúng schema CLIP thuần trong CONTRACT.md (clip lặp, mẫu cuối ≈ đầu < 2°).
//
// Chọn clip theo profile id/kind:
//   - Waddle: humanoid lùn/chibi (kind 'nonhuman', 2 chân, tay ngắn).
//   - ReptileSlither: profile có tail_1..n (bò sát / rồng).
//   - SpiderWalk: profile có 6 chân upperLeg_1..6 (nhện).
// Các builder tự phát hiện xương có trong profile và bỏ qua xương thiếu
// (ghi trong giới hạn từng clip).
//
// GIỚI HẠN (thật):
// - Waddle: lắc hông là xoay hips rz + dịch x; bàn chân không có IK giữ
//   tiếp đất nên có thể trượt ngang nhẹ (~vài cm) — xấp xỉ weight-shift.
// - ReptileSlither: sóng đuôi là sin trễ pha dọc tail_1..5; nếu profile
//   không có đuôi thì chỉ còn sóng cột sống, chân bước nhỏ.
// - SpiderWalk: tripod gait là 2 nhóm 3 chân ngược pha; chân nhện thật có
//   khớp gối hướng ra ngoài, còn ở đây xoay quanh X như chân thú — là xấp xỉ.
// - KHÔNG có ground-contact solver cho cả 3 clip.

const D2R = Math.PI / 180;
const TAU = Math.PI * 2;

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

function timesFor(duration, fps) {
  const n = Math.round(duration * fps) + 1;
  const times = new Array(n);
  for (let i = 0; i < n; i++) times[i] = i / fps;
  times[n - 1] = duration;
  return times;
}

function track(times, fn) {
  const rotationsDeg = new Array(times.length);
  for (let i = 0; i < times.length; i++) {
    const r = fn(times[i]);
    rotationsDeg[i] = [+r[0].toFixed(4), +r[1].toFixed(4), +r[2].toFixed(4)];
  }
  return { times, rotationsDeg };
}

function trackWithPos(times, rotFn, posFn) {
  const tr = track(times, rotFn);
  tr.positions = times.map((t) => posFn(t).map((v) => +v.toFixed(5)));
  return tr;
}

function makeClip(name, duration, fps, tracks) {
  return { name, duration, fps, procedural: true, tracks };
}

function hipY(profile) {
  const hips = (profile.bones || []).find((b) => b.name === 'hips');
  if (hips && Array.isArray(hips.pos)) return hips.pos[1];
  return (profile.proportions?.legRatio ?? 0.53) * (profile.heightM ?? 1.8);
}

function hasBone(profile, name) {
  return (profile.bones || []).some((b) => b.name === name);
}

// Chuỗi chân 2 bên kiểu humanoid: ưu tiên profile.ikChains (leg_L/R),
// fallback upperLeg_L/R. (Regex cũ bỏ sót front/hindUpperLeg_* của bò sát.)
function bipedLegChains(profile) {
  const chains = [];
  const ik = profile.ikChains || {};
  for (const [id, ch] of Object.entries(ik)) {
    if (!/leg/i.test(id) || !ch || typeof ch !== 'object') continue;
    const upper = ch.mid;
    if (!upper || !hasBone(profile, upper)) continue;
    chains.push({ suffix: id.replace(/^leg_?/i, '') || id, upper, lower: ch.end, foot: ch.effector });
  }
  if (chains.length) return chains;
  for (const s of ['L', 'R']) {
    if (hasBone(profile, `upperLeg_${s}`)) {
      chains.push({ suffix: s, upper: `upperLeg_${s}`, lower: `lowerLeg_${s}`, foot: `foot_${s}` });
    }
  }
  return chains;
}

// Mọi chuỗi chân: ưu tiên profile.ikChains (nhện dùng leg_FL..BR với
// mid=leg_XX, end=leg_XX_mid, effector=leg_XX_tip — regex upperLeg_* cũ
// bỏ sót nên SpiderWalk từng không có track chân nào).
function allLegChains(profile) {
  const chains = [];
  const ik = profile.ikChains || {};
  for (const [id, ch] of Object.entries(ik)) {
    if (!/leg/i.test(id) || !ch || typeof ch !== 'object') continue;
    const upper = ch.mid;
    if (!upper || !hasBone(profile, upper)) continue;
    chains.push({ suffix: id.replace(/^leg_?/i, '') || id, upper, lower: ch.end, foot: ch.effector });
  }
  if (chains.length) return chains;
  for (const b of profile.bones || []) {
    // 'upperLeg_FL' (u thường) và 'frontUpperLeg_L' (U hoa sau tiền tố).
    const m = /^(front|hind)?[Uu]pperLeg_(.+)$/.exec(b.name);
    if (!m) continue;
    const s = m[2];
    const prefix = m[1] ? m[1] : '';
    chains.push({
      suffix: s,
      upper: b.name,
      // Không tiền tố: lowerLeg_/foot_ (chữ thường); có tiền tố
      // front/hind: frontLowerLeg_/frontFoot_ (chữ hoa F).
      lower: prefix ? `${prefix}LowerLeg_${s}` : `lowerLeg_${s}`,
      foot: prefix ? `${prefix}Foot_${s}` : `foot_${s}`,
    });
  }
  return chains;
}

function tailBones(profile) {
  return (profile.bones || [])
    .filter((b) => /^tail_\d+$/.test(b.name))
    .map((b) => b.name)
    .sort((a, b) => parseInt(a.split('_')[1], 10) - parseInt(b.split('_')[1], 10));
}

// ---------------------------------------------------------------------------
// FK tối giản (chỉ phục vụ tự kiểm travelOf trong file này).
// Quy ước khớp CONTRACT: xoay của xương B xoay các con của B quanh gốc của B;
// Euler XYZ: R = Rx * Ry * Rz. Hips dùng positions tuyệt đối nếu track có.
// ---------------------------------------------------------------------------
function matMul(A, B) {
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++)
      for (let k = 0; k < 3; k++) C[i][j] += A[i][k] * B[k][j];
  return C;
}
function matVec(M, v) {
  return [
    M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
    M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
    M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2],
  ];
}
function eulerMatXYZ([rx, ry, rz]) {
  const cx = Math.cos(rx * D2R), sx = Math.sin(rx * D2R);
  const cy = Math.cos(ry * D2R), sy = Math.sin(ry * D2R);
  const cz = Math.cos(rz * D2R), sz = Math.sin(rz * D2R);
  const Rx = [[1, 0, 0], [0, cx, -sx], [0, sx, cx]];
  const Ry = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]];
  const Rz = [[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]];
  return matMul(matMul(Rx, Ry), Rz);
}
function sortedBones(profile) {
  const byName = new Map((profile.bones || []).map((b) => [b.name, b]));
  const depth = new Map();
  const getDepth = (b) => {
    if (depth.has(b.name)) return depth.get(b.name);
    depth.set(b.name, 0);
    const d = (!b.parent || !byName.has(b.parent)) ? 0 : getDepth(byName.get(b.parent)) + 1;
    depth.set(b.name, d);
    return d;
  };
  return [...(profile.bones || [])].sort((a, b) => getDepth(a) - getDepth(b));
}
function frameCount(clip) {
  const k = Object.keys(clip.tracks)[0];
  return k ? clip.tracks[k].times.length : 0;
}
function fkPositions(profile, clip, boneName) {
  const bones = sortedBones(profile);
  const n = frameCount(clip);
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    const world = new Map();
    for (const b of bones) {
      const tr = clip.tracks[b.name];
      const rot = tr ? tr.rotationsDeg[i] : [0, 0, 0];
      const R = eulerMatXYZ(rot);
      if (!b.parent || !world.has(b.parent)) {
        let pos = b.pos ? [...b.pos] : [0, 0, 0];
        if (b.name === 'hips' && tr && tr.positions) pos = [...tr.positions[i]];
        world.set(b.name, { pos, R });
      } else {
        const p = world.get(b.parent);
        const off = matVec(p.R, b.pos || [0, 0, 0]);
        world.set(b.name, {
          pos: [p.pos[0] + off[0], p.pos[1] + off[1], p.pos[2] + off[2]],
          R: matMul(p.R, R),
        });
      }
    }
    const w = world.get(boneName);
    out[i] = w ? w.pos : null;
  }
  return out;
}

function travelOf(clip, profile, boneName) {
  const pos = fkPositions(profile, clip, boneName).filter(Boolean);
  if (pos.length < 2) return 0;
  const p0 = pos[0];
  let max = 0;
  for (const p of pos) {
    const d = Math.hypot(p[0] - p0[0], p[1] - p0[1], p[2] - p0[2]);
    if (d > max) max = d;
  }
  return max;
}

function loopErrorDeg(clip) {
  let max = 0;
  for (const tr of Object.values(clip.tracks)) {
    const a = tr.rotationsDeg[0];
    const b = tr.rotationsDeg[tr.rotationsDeg.length - 1];
    for (let k = 0; k < 3; k++) max = Math.max(max, Math.abs(b[k] - a[k]));
  }
  return max;
}

function assertTravel(clip, profile, need) {
  for (const [bone, min] of Object.entries(need)) {
    if (!hasBone(profile, bone)) continue;
    const t = travelOf(clip, profile, bone);
    if (!(t > min)) {
      throw new Error(`${clip.name}: travel ${bone} = ${t.toFixed(3)} m < ${min} m (limb-dead?)`);
    }
  }
}
function assertLoop(clip) {
  const e = loopErrorDeg(clip);
  if (!(e < 2)) throw new Error(`${clip.name}: loop sai lệch đầu-cuối ${e.toFixed(2)}° >= 2°`);
}

// ---------------------------------------------------------------------------
// Waddle — chibi lắc hông 2 bên, 1.2 s, lặp.
// Hông lắc rz ±7° + dịch x ±0.03 m, chân bước nhỏ ±12°, tay ngắn vung ±15°
// ngược pha chân, đầu nghiêng bù trừ.
// ---------------------------------------------------------------------------
export function buildWaddleClip(profile, { fps = 30 } = {}) {
  const duration = 1.2;
  const times = timesFor(duration, fps);
  const p = (t) => (TAU * t) / duration;
  const hipY0 = hipY(profile);
  const legs = bipedLegChains(profile);
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [0, 2 * Math.sin(p(t)), 7 * Math.sin(p(t))],
      (t) => [0.03 * Math.sin(p(t)), hipY0 + 0.015 * ((1 - Math.cos(2 * p(t))) / 2), 0],
    ),
    spine: track(times, (t) => [0, 0, -3 * Math.sin(p(t))]),
    chest: track(times, (t) => [0, 0, 3 * Math.sin(p(t))]),
    head: track(times, (t) => [0, 0, -3 * Math.sin(p(t))]),
    shoulder_L: track(times, (t) => [0, -15 * Math.sin(p(t)), 3 * Math.sin(p(t))]),
    shoulder_R: track(times, (t) => [0, 15 * Math.sin(p(t)), -3 * Math.sin(p(t))]),
    lowerArm_L: track(times, (t) => [0, 0, 8 + 4 * Math.sin(p(t))]),
    lowerArm_R: track(times, (t) => [0, 0, -(8 + 4 * Math.sin(p(t)))]),
  };
  legs.forEach((ch, i) => {
    const ph = i === 0 ? 0 : Math.PI; // chân trái / phải ngược pha
    tracks[ch.upper] = track(times, (t) => [-12 * Math.sin(p(t) + ph), 0, 0]);
    if (hasBone(profile, ch.lower)) {
      tracks[ch.lower] = track(times, (t) => [8 + 8 * Math.sin(p(t) + ph + 1.0), 0, 0]);
    }
    if (hasBone(profile, ch.foot)) {
      tracks[ch.foot] = track(times, (t) => [5 * Math.sin(p(t) + ph + 0.7), 0, 0]);
    }
  });
  const clip = makeClip('Waddle', duration, fps, tracks);
  assertTravel(clip, profile, { hand_L: 0.05, hand_R: 0.05, foot_L: 0.05, foot_R: 0.05 });
  assertLoop(clip);
  return clip;
}

// ---------------------------------------------------------------------------
// ReptileSlither — bò sát uốn đuôi, 1.6 s, lặp.
// Sóng ngang chạy dọc đuôi: tail_i ry = 22° * sin(p - i*0.7); cột sống +
// hông uốn theo sóng trễ pha; 2 chân bước nhỏ ±8°.
// ---------------------------------------------------------------------------
export function buildReptileSlitherClip(profile, { fps = 30 } = {}) {
  const duration = 1.6;
  const times = timesFor(duration, fps);
  const p = (t) => (TAU * t) / duration;
  const hipY0 = hipY(profile);
  const tails = tailBones(profile);
  const legs = bipedLegChains(profile);
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [0, 5 * Math.sin(p(t) - 0.2), 1.5 * Math.sin(p(t))],
      (t) => [0, hipY0 + 0.008 * ((1 - Math.cos(2 * p(t))) / 2), 0],
    ),
    spine: track(times, (t) => [0, 6 * Math.sin(p(t)), 0]),
    chest: track(times, (t) => [0, 6 * Math.sin(p(t) - 0.5), 0]),
    head: track(times, (t) => [0, 4 * Math.sin(p(t) - 0.9), 0]),
  };
  tails.forEach((name, i) => {
    tracks[name] = track(times, (t) => [
      0,
      22 * Math.sin(p(t) - i * 0.7),
      4 * Math.sin(p(t) - i * 0.7 + 0.5),
    ]);
  });
  legs.forEach((ch, i) => {
    const ph = i === 0 ? 0 : Math.PI;
    tracks[ch.upper] = track(times, (t) => [-8 * Math.sin(p(t) + ph), 0, 0]);
    if (hasBone(profile, ch.lower)) {
      tracks[ch.lower] = track(times, (t) => [6 + 6 * Math.sin(p(t) + ph + 1.0), 0, 0]);
    }
  });
  const clip = makeClip('ReptileSlither', duration, fps, tracks);
  if (tails.length > 0) {
    assertTravel(clip, profile, { [tails[tails.length - 1]]: 0.1 });
  }
  const need = {};
  for (const ch of legs) need[ch.foot] = 0.03;
  assertTravel(clip, profile, need);
  assertLoop(clip);
  return clip;
}

// ---------------------------------------------------------------------------
// SpiderWalk — nhện 6 chân, tripod gait, 1.2 s, lặp.
// Nhóm A = chân 1,3,5; nhóm B = chân 2,4,6 — 2 nhóm ngược pha nhau.
// Hậu tố chân là số (upperLeg_1..6); nếu profile dùng hậu tố khác thì xen kẽ
// theo thứ tự phát hiện.
// ---------------------------------------------------------------------------
export function buildSpiderWalkClip(profile, { fps = 30 } = {}) {
  const duration = 1.2;
  const times = timesFor(duration, fps);
  const p = (t) => (TAU * t) / duration;
  const hipY0 = hipY(profile);
  const legs = allLegChains(profile);
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [0, 0, 2 * Math.sin(p(t))],
      (t) => [0, hipY0 + 0.008 * ((1 - Math.cos(2 * p(t))) / 2), 0],
    ),
    spine: track(times, (t) => [0, 2 * Math.sin(p(t)), 0]),
    head: track(times, (t) => [0, -2 * Math.sin(p(t)), 0]),
  };
  legs.forEach((ch, i) => {
    // Tripod gait chuẩn: nhóm A = FL + MR + BL (pha 0), nhóm B = FR + ML + BR
    // (pha nửa chu kỳ). Hậu tố số (upperLeg_1..6) thì lẻ nhóm A, chẵn nhóm B;
    // hậu tố lạ thì xen kẽ theo thứ tự phát hiện.
    const TRIPOD_A = new Set(['FL', 'MR', 'BL']);
    const num = parseInt(ch.suffix, 10);
    let phase;
    if (TRIPOD_A.has(ch.suffix)) phase = 0;
    else if (['FR', 'ML', 'BR'].includes(ch.suffix)) phase = 0.5;
    else if (Number.isFinite(num)) phase = num % 2 === 1 ? 0 : 0.5;
    else phase = (i % 2) * 0.5;
    const ph = (t) => p(t) - TAU * phase;
    tracks[ch.upper] = track(times, (t) => [-22 * Math.sin(ph(t)), 0, 0]);
    if (hasBone(profile, ch.lower)) {
      tracks[ch.lower] = track(times, (t) => [12 + 10 * Math.sin(ph(t) + 1.1), 0, 0]);
    }
    if (hasBone(profile, ch.foot)) {
      tracks[ch.foot] = track(times, (t) => [6 * Math.sin(ph(t) + 0.7), 0, 0]);
    }
  });
  const clip = makeClip('SpiderWalk', duration, fps, tracks);
  const need = {};
  for (const ch of legs) need[ch.foot] = 0.03;
  assertTravel(clip, profile, need);
  assertLoop(clip);
  return clip;
}

export const CLIPS = {
  Waddle: buildWaddleClip,
  ReptileSlither: buildReptileSlitherClip,
  SpiderWalk: buildSpiderWalkClip,
};

export function listClips() {
  return Object.keys(CLIPS);
}
