// 15-clip-monster.js
// RIGA 2.0 — Clip PROCEDURAL cho monster: Slam (2 tay đập đất) /
// Roar (gầm: ngửa đầu, há miệng, 2 tay giơ) / TailSwipe (đuôi quét ngang).
// Mọi clip tự sinh bằng keyframe smoothstep / sin theo phase — KHÔNG phải mocap.
// ES module thuần: không DOM, không import three.
// Mỗi clip export buildXxxClip(profile, {fps}) + CLIPS + listClips,
// theo đúng schema CLIP thuần trong CONTRACT.md (clip 1 lần, không cần loop).
//
// Tay phụ (monster 4 tay): cặp tay thứ 2 (upperArm_L2/R2, ...) đánh lệch pha
// tay chính 0.5 chu kỳ của nửa nhịp giơ–đập (0.6 s) — thực hiện bằng cách
// dịch + nén keyframe của tay chính thêm 0.3 s (shiftKeys), vẫn kết thúc ở
// tư thế nghỉ cuối clip.
// Đuôi: tail_1..n quét trễ pha dần từ gốc ra ngọn.
//
// GIỚI HẠN (thật):
// - Slam không có va chạm đất / rung màn hình / bụi: chỉ có động tác tay +
//   gập người + hạ hips; game logic tự thêm hiệu ứng lúc tay chạm đất.
// - Roar: "há miệng" chỉ là xoay jaw ~26° (nếu profile có xương jaw);
//   không có morph mặt hay âm thanh.
// - TailSwipe: nếu profile không có xương tail_* thì chỉ còn xoay hông/ngực.
// - Không có IK tay chạm đất: tay đập tới đâu là do góc keyframe, có thể
//   chưa chạm đúng mặt đất nếu tỉ lệ tay của profile lạ.

const D2R = Math.PI / 180;
const TAU = Math.PI * 2;

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function smoothstep(u) {
  u = clamp(u, 0, 1);
  return u * u * (3 - 2 * u);
}

function kf(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const u = (t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]);
      return lerp(keys[i - 1][1], keys[i][1], smoothstep(u));
    }
  }
  return keys[keys.length - 1][1];
}

// Dịch keyframe trễ `delay` giây nhưng vẫn kết thúc đúng cuối clip:
// key ở t=0 dời tới `delay`, key ở t=duration giữ nguyên (nén dần về cuối).
function shiftKeys(keys, delay, duration) {
  return keys.map(([t, v]) => [t + delay * (1 - t / duration), v]);
}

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

// Các chuỗi tay: upperArm_<suffix> -> {shoulder, upper, lower, hand}.
// suffix L/R là tay chính, suffix khác (L2/R2/...) là tay phụ.
function armChains(profile) {
  // Ưu tiên profile.ikChains (nguồn chuẩn theo CONTRACT): arm_L/R là tay
  // chính, arm2_L/R là tay phụ (monster). Fallback regex gồm cả upperArm2_*.
  const chains = [];
  const ik = profile.ikChains || {};
  for (const [id, ch] of Object.entries(ik)) {
    if (!/^arm/i.test(id) || !ch || typeof ch !== 'object') continue;
    const upper = ch.mid;
    if (!upper || !hasBone(profile, upper)) continue;
    const suffix = id.replace(/^arm2?_?/i, '') || id;
    chains.push({
      suffix,
      shoulder: ch.root,
      upper,
      lower: ch.end,
      hand: ch.effector,
      primary: !/^arm2/i.test(id),
    });
  }
  if (chains.length) return chains;
  for (const b of profile.bones || []) {
    const m = /^upperArm(2?)_(.+)$/.exec(b.name);
    if (!m) continue;
    const s = m[2];
    const second = m[1] === '2';
    chains.push({
      suffix: s,
      shoulder: second ? `shoulder2_${s}` : `shoulder_${s}`,
      upper: b.name,
      lower: second ? `lowerArm2_${s}` : `lowerArm_${s}`,
      hand: second ? `hand2_${s}` : `hand_${s}`,
      primary: !second && (s === 'L' || s === 'R'),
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

function assertTravel(clip, profile, need) {
  for (const [bone, min] of Object.entries(need)) {
    if (!hasBone(profile, bone)) continue;
    const t = travelOf(clip, profile, bone);
    if (!(t > min)) {
      throw new Error(`${clip.name}: travel ${bone} = ${t.toFixed(3)} m < ${min} m (limb-dead?)`);
    }
  }
}

// Dấu gương cho tay: tay trái dọc +X, tay phải dọc -X ở T-pose.
// rz dương giơ tay trái lên; tay phải dùng dấu ngược. suffix L2/R2 theo bên.
function armSideSign(chain) {
  return chain.suffix.startsWith('R') ? -1 : 1;
}

// ---------------------------------------------------------------------------
// Slam — 2 tay đập đất, 1.2 s, 1 lần.
// Giơ cao 0–0.45 s → đập xuống 0.45–0.65 s (gập người + hạ hips) → thu về.
// Tay phụ (nếu có) trễ 0.3 s ≈ 0.5 chu kỳ nửa nhịp giơ–đập.
// ---------------------------------------------------------------------------
export function buildSlamClip(profile, { fps = 30 } = {}) {
  const duration = 1.2;
  const times = timesFor(duration, fps);
  const hipY0 = hipY(profile);
  const chains = armChains(profile);
  const ARM2_DELAY_S = 0.3;
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [0, 0, 0],
      (t) => [0, kf(t, [[0, hipY0], [0.45, hipY0 + 0.02], [0.65, hipY0 - 0.09], [0.85, hipY0 - 0.02], [1.2, hipY0]]), 0],
    ),
    chest: track(times, (t) => [
      kf(t, [[0, 0], [0.45, -8], [0.65, 28], [0.85, 10], [1.2, 0]]),
      0,
      0,
    ]),
    head: track(times, (t) => [
      kf(t, [[0, 0], [0.65, 12], [1.2, 0]]),
      0,
      0,
    ]),
  };
  for (const ch of chains) {
    const s = armSideSign(ch);
    const rzKeys = [[0, 10], [0.45, 140], [0.65, 15], [0.85, 25], [1.2, 10]];
    const elKeys = [[0, 10], [0.45, 25], [0.65, 5], [1.2, 10]];
    const useRz = ch.primary ? rzKeys : shiftKeys(rzKeys, ARM2_DELAY_S, duration);
    const useEl = ch.primary ? elKeys : shiftKeys(elKeys, ARM2_DELAY_S, duration);
    if (hasBone(profile, ch.shoulder)) {
      tracks[ch.shoulder] = track(times, (t) => [0, 0, s * kf(t, useRz)]);
    }
    if (hasBone(profile, ch.lower)) {
      tracks[ch.lower] = track(times, (t) => [0, 0, s * kf(t, useEl)]);
    }
  }
  const clip = makeClip('Slam', duration, fps, tracks);
  assertTravel(clip, profile, { hand_L: 0.15, hand_R: 0.15 });
  return clip;
}

// ---------------------------------------------------------------------------
// Roar — gầm, 1.6 s, 1 lần.
// Ngửa đầu + há miệng (jaw), 2 tay giơ cao, ngực ưỡn ra sau, giữ rồi thu về.
// Tay phụ trễ 0.3 s như Slam.
// ---------------------------------------------------------------------------
export function buildRoarClip(profile, { fps = 30 } = {}) {
  const duration = 1.6;
  const times = timesFor(duration, fps);
  const hipY0 = hipY(profile);
  const chains = armChains(profile);
  const ARM2_DELAY_S = 0.3;
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [0, 0, 0],
      (t) => [0, kf(t, [[0, hipY0], [0.5, hipY0 + 0.03], [1.1, hipY0 + 0.03], [1.6, hipY0]]), 0],
    ),
    chest: track(times, (t) => [
      kf(t, [[0, 0], [0.5, -12], [1.1, -12], [1.6, 0]]),
      0,
      0,
    ]),
    head: track(times, (t) => [
      kf(t, [[0, 0], [0.4, -20], [1.1, -20], [1.6, 0]]),
      0,
      0,
    ]),
  };
  if (hasBone(profile, 'jaw')) {
    tracks.jaw = track(times, (t) => [
      kf(t, [[0, 0], [0.4, 26], [1.1, 26], [1.6, 0]]),
      0,
      0,
    ]);
  }
  for (const ch of chains) {
    const s = armSideSign(ch);
    const rzKeys = [[0, 5], [0.5, 120], [1.1, 120], [1.6, 5]];
    const useRz = ch.primary ? rzKeys : shiftKeys(rzKeys, ARM2_DELAY_S, duration);
    if (hasBone(profile, ch.shoulder)) {
      tracks[ch.shoulder] = track(times, (t) => [0, 0, s * kf(t, useRz)]);
    }
    if (hasBone(profile, ch.lower)) {
      tracks[ch.lower] = track(times, (t) => [0, 0, s * 12]);
    }
  }
  const clip = makeClip('Roar', duration, fps, tracks);
  assertTravel(clip, profile, { hand_L: 0.1, hand_R: 0.1 });
  return clip;
}

// ---------------------------------------------------------------------------
// TailSwipe — đuôi quét ngang, 1.1 s, 1 lần.
// Sóng ngang chạy từ gốc đuôi ra ngọn: tail_i trễ pha i*0.55 rad so với hông;
// envelope sin(pi*t/T) để bắt đầu/kết thúc ở tư thế nghỉ.
// ---------------------------------------------------------------------------
export function buildTailSwipeClip(profile, { fps = 30 } = {}) {
  const duration = 1.1;
  const times = timesFor(duration, fps);
  const tails = tailBones(profile);
  const tracks = {
    hips: track(times, (t) => {
      const env = Math.sin((Math.PI * t) / duration);
      return [0, 22 * env * Math.sin((TAU * t) / duration - 0.4), 0];
    }),
    chest: track(times, (t) => {
      const env = Math.sin((Math.PI * t) / duration);
      return [0, 15 * env * Math.sin((TAU * t) / duration - 0.7), 0];
    }),
    head: track(times, (t) => {
      const env = Math.sin((Math.PI * t) / duration);
      return [0, -10 * env * Math.sin((TAU * t) / duration - 0.7), 0];
    }),
  };
  tails.forEach((name, i) => {
    tracks[name] = track(times, (t) => {
      const env = Math.sin((Math.PI * t) / duration);
      const ph = (TAU * t) / duration - i * 0.55;
      return [0, 32 * env * Math.sin(ph), 6 * env * Math.sin(ph + 0.5)];
    });
  });
  const clip = makeClip('TailSwipe', duration, fps, tracks);
  if (tails.length > 0) {
    assertTravel(clip, profile, { [tails[tails.length - 1]]: 0.1 });
  }
  return clip;
}

export const CLIPS = {
  Slam: buildSlamClip,
  Roar: buildRoarClip,
  TailSwipe: buildTailSwipeClip,
};

export function listClips() {
  return Object.keys(CLIPS);
}
