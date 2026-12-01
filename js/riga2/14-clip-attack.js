// 14-clip-attack.js
// RIGA 2.0 — Clip PROCEDURAL hành động 1 lần (không lặp) cho humanoid:
// Attack (đấm) / Thrust (đâm thẳng) / Slash (chém ngang) /
// Jump (nhảy) / Hurt (giật lùi) / Death (ngã, nằm yên cuối).
// Mọi clip tự sinh bằng nội suy keyframe smoothstep — KHÔNG phải mocap.
// ES module thuần: không DOM, không import three.
// Mỗi clip export buildXxxClip(profile, {fps}) + CLIPS + listClips,
// theo đúng schema CLIP thuần trong CONTRACT.md:
//   buildClip(profile, {fps}) => {name, duration, fps, procedural:true,
//     tracks:{ bone:{ times, rotationsDeg, positions? } }}
//   - times bắt đầu 0, đủ mẫu round(duration*fps)+1, số hữu hạn.
//   - clip 1 lần không cần loop; Death đứng yên hẳn ở cuối (0.5 s cuối).
//   - positions chỉ có ở hips khi có root motion (lunge / nhảy / ngã).
//
// GIỚI HẠN (thật):
// - Đòn đánh không có va chạm / hit-stop / IK tay chạm mục tiêu: cổ tay chỉ
//   đi theo đường cong keyframe trong không khí.
// - Jump: quỹ đạo hips là smoothstep qua các key, không phải parabola vật lý
//   thật; không có ground-contact solver nên chân có thể xuyên đất nhẹ lúc
//   tiếp đất nếu profile có chân ngắn bất thường.
// - Death: ngã ngửa bằng xoay hips -78° + hạ hips; không mô phỏng va đập.

const D2R = Math.PI / 180;

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function smoothstep(u) {
  u = clamp(u, 0, 1);
  return u * u * (3 - 2 * u);
}

// Nội suy keyframe: keys = [[t0,v0],[t1,v1],...] tăng dần, smoothstep giữa keys.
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

// Độ di chuyển lớn nhất của 1 xương so với frame đầu (m).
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
    const t = travelOf(clip, profile, bone);
    if (!(t > min)) {
      throw new Error(`${clip.name}: travel ${bone} = ${t.toFixed(3)} m < ${min} m (limb-dead?)`);
    }
  }
}

// ---------------------------------------------------------------------------
// Attack — đấm tay phải, 0.9 s, 1 lần.
// Windup 0–0.25 s (tay co về sau), strike 0.25–0.45 s (vươn thẳng),
// giữ 0.45–0.55 s, thu về 0.55–0.9 s.
// Tay phải (dọc -X ở T-pose) đưa về trước = ry dương.
// ---------------------------------------------------------------------------
export function buildAttackClip(profile, { fps = 30 } = {}) {
  const duration = 0.9;
  const times = timesFor(duration, fps);
  const tracks = {
    hips: track(times, (t) => [
      0,
      kf(t, [[0, 0], [0.25, -12], [0.45, 18], [0.55, 18], [0.9, 0]]),
      0,
    ]),
    chest: track(times, (t) => [
      kf(t, [[0, 0], [0.45, 8], [0.55, 8], [0.9, 0]]),
      kf(t, [[0, 0], [0.25, -8], [0.45, 14], [0.55, 14], [0.9, 0]]),
      0,
    ]),
    head: track(times, (t) => [
      0,
      kf(t, [[0, 0], [0.25, -6], [0.45, 8], [0.9, 0]]),
      0,
    ]),
    shoulder_R: track(times, (t) => [
      0,
      kf(t, [[0, 0], [0.25, -18], [0.45, 55], [0.55, 55], [0.9, 0]]),
      kf(t, [[0, 0], [0.25, 10], [0.45, 0], [0.9, 0]]),
    ]),
    lowerArm_R: track(times, (t) => [
      0,
      0,
      kf(t, [[0, -8], [0.25, -55], [0.45, -8], [0.55, -8], [0.9, -8]]),
    ]),
    shoulder_L: track(times, (t) => [
      0,
      kf(t, [[0, 0], [0.25, 8], [0.45, -10], [0.9, 0]]),
      0,
    ]),
    lowerArm_L: track(times, (t) => [0, 0, 12]),
  };
  const clip = makeClip('Attack', duration, fps, tracks);
  assertTravel(clip, profile, { hand_R: 0.15 });
  return clip;
}

// ---------------------------------------------------------------------------
// Thrust — đâm thẳng tay phải + lao người về trước, 0.8 s, 1 lần.
// Hips lao +Z 0.16 m, tay duỗi thẳng gần hết.
// ---------------------------------------------------------------------------
export function buildThrustClip(profile, { fps = 30 } = {}) {
  const duration = 0.8;
  const times = timesFor(duration, fps);
  const hipY0 = hipY(profile);
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [
        0,
        kf(t, [[0, 0], [0.3, -8], [0.5, 15], [0.8, 0]]),
        0,
      ],
      (t) => [0, hipY0, kf(t, [[0, 0], [0.3, 0.02], [0.5, 0.16], [0.8, 0]])],
    ),
    chest: track(times, (t) => [
      kf(t, [[0, 0], [0.5, 10], [0.8, 0]]),
      kf(t, [[0, 0], [0.3, -6], [0.5, 10], [0.8, 0]]),
      0,
    ]),
    head: track(times, (t) => [0, kf(t, [[0, 0], [0.5, 6], [0.8, 0]]), 0]),
    shoulder_R: track(times, (t) => [
      0,
      kf(t, [[0, 0], [0.3, -10], [0.5, 68], [0.8, 0]]),
      0,
    ]),
    lowerArm_R: track(times, (t) => [
      0,
      0,
      kf(t, [[0, -10], [0.3, -45], [0.5, -2], [0.8, -10]]),
    ]),
    shoulder_L: track(times, (t) => [
      0,
      kf(t, [[0, 0], [0.3, 6], [0.5, -14], [0.8, 0]]),
      0,
    ]),
    lowerArm_L: track(times, (t) => [0, 0, 15]),
    upperLeg_L: track(times, (t) => [
      kf(t, [[0, 0], [0.5, -18], [0.8, 0]]),
      0,
      0,
    ]),
    upperLeg_R: track(times, (t) => [
      kf(t, [[0, 0], [0.5, 12], [0.8, 0]]),
      0,
      0,
    ]),
  };
  const clip = makeClip('Thrust', duration, fps, tracks);
  assertTravel(clip, profile, { hand_R: 0.15 });
  return clip;
}

// ---------------------------------------------------------------------------
// Slash — chém ngang tay phải, 0.9 s, 1 lần.
// Windup: tay giơ cao sang phải sau; slash: quét ngang qua trước mặt sang trái.
// ---------------------------------------------------------------------------
export function buildSlashClip(profile, { fps = 30 } = {}) {
  const duration = 0.9;
  const times = timesFor(duration, fps);
  const tracks = {
    hips: track(times, (t) => [
      0,
      kf(t, [[0, 0], [0.3, -18], [0.55, 25], [0.9, 0]]),
      0,
    ]),
    chest: track(times, (t) => [
      kf(t, [[0, 0], [0.55, 6], [0.9, 0]]),
      kf(t, [[0, 0], [0.3, -12], [0.55, 18], [0.9, 0]]),
      0,
    ]),
    shoulder_R: track(times, (t) => [
      0,
      kf(t, [[0, 0], [0.3, -40], [0.55, 50], [0.9, 0]]),
      kf(t, [[0, 0], [0.3, 45], [0.55, 15], [0.9, 0]]),
    ]),
    lowerArm_R: track(times, (t) => [
      0,
      0,
      kf(t, [[0, -8], [0.3, -35], [0.55, -8], [0.9, -8]]),
    ]),
    shoulder_L: track(times, (t) => [
      0,
      kf(t, [[0, 0], [0.3, 10], [0.55, -12], [0.9, 0]]),
      0,
    ]),
    lowerArm_L: track(times, (t) => [0, 0, 12]),
    head: track(times, (t) => [
      0,
      kf(t, [[0, 0], [0.3, -10], [0.55, 12], [0.9, 0]]),
      0,
    ]),
  };
  const clip = makeClip('Slash', duration, fps, tracks);
  assertTravel(clip, profile, { hand_R: 0.15 });
  return clip;
}

// ---------------------------------------------------------------------------
// Jump — nhảy, 1.2 s, 1 lần.
// Cúi 0–0.3 s → bật lên (đỉnh ~0.55 s, hips +0.45 m) → rơi → tiếp đất 1.05–1.2 s.
// ---------------------------------------------------------------------------
export function buildJumpClip(profile, { fps = 30 } = {}) {
  const duration = 1.2;
  const times = timesFor(duration, fps);
  const hipY0 = hipY(profile);
  const yKeys = [[0, hipY0], [0.3, hipY0 - 0.12], [0.55, hipY0 + 0.45], [0.9, hipY0 + 0.05], [1.05, hipY0 - 0.05], [1.2, hipY0]];
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [0, 0, 0],
      (t) => [0, kf(t, yKeys), 0],
    ),
    chest: track(times, (t) => [
      kf(t, [[0, 0], [0.3, 12], [0.55, -5], [0.9, 2], [1.2, 0]]),
      0,
      0,
    ]),
    upperLeg_L: track(times, (t) => [
      kf(t, [[0, 0], [0.3, 25], [0.55, -15], [0.9, 10], [1.05, 30], [1.2, 0]]),
      0,
      0,
    ]),
    upperLeg_R: track(times, (t) => [
      kf(t, [[0, 0], [0.3, 25], [0.55, -15], [0.9, 10], [1.05, 30], [1.2, 0]]),
      0,
      0,
    ]),
    lowerLeg_L: track(times, (t) => [
      kf(t, [[0, 5], [0.3, 45], [0.55, 25], [0.9, 15], [1.05, 35], [1.2, 5]]),
      0,
      0,
    ]),
    lowerLeg_R: track(times, (t) => [
      kf(t, [[0, 5], [0.3, 45], [0.55, 25], [0.9, 15], [1.05, 35], [1.2, 5]]),
      0,
      0,
    ]),
    shoulder_L: track(times, (t) => [
      0,
      kf(t, [[0, 0], [0.3, 20], [0.55, -30], [0.9, -10], [1.2, 0]]),
      kf(t, [[0, 0], [0.55, 60], [0.9, 20], [1.2, 0]]),
    ]),
    shoulder_R: track(times, (t) => [
      0,
      kf(t, [[0, 0], [0.3, -20], [0.55, 30], [0.9, 10], [1.2, 0]]),
      kf(t, [[0, 0], [0.55, -60], [0.9, -20], [1.2, 0]]),
    ]),
  };
  const clip = makeClip('Jump', duration, fps, tracks);
  assertTravel(clip, profile, { hand_L: 0.05, hand_R: 0.05, foot_L: 0.05, foot_R: 0.05 });
  return clip;
}

// ---------------------------------------------------------------------------
// Hurt — giật lùi vì trúng đòn, 0.6 s, 1 lần.
// Người ngửa ra sau, hips lùi -Z 0.14 m, 2 tay vung lên.
// ---------------------------------------------------------------------------
export function buildHurtClip(profile, { fps = 30 } = {}) {
  const duration = 0.6;
  const times = timesFor(duration, fps);
  const hipY0 = hipY(profile);
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [
        kf(t, [[0, 0], [0.15, -14], [0.6, 0]]),
        0,
        0,
      ],
      (t) => [0, kf(t, [[0, hipY0], [0.15, hipY0 - 0.03], [0.6, hipY0]]), kf(t, [[0, 0], [0.15, -0.14], [0.35, -0.1], [0.6, 0]])],
    ),
    chest: track(times, (t) => [
      kf(t, [[0, 0], [0.15, -16], [0.6, 0]]),
      0,
      0,
    ]),
    head: track(times, (t) => [
      kf(t, [[0, 0], [0.15, -12], [0.6, 0]]),
      0,
      0,
    ]),
    shoulder_L: track(times, (t) => [
      0,
      0,
      kf(t, [[0, 0], [0.15, 45], [0.4, 20], [0.6, 0]]),
    ]),
    shoulder_R: track(times, (t) => [
      0,
      0,
      kf(t, [[0, 0], [0.15, -45], [0.4, -20], [0.6, 0]]),
    ]),
    upperLeg_L: track(times, (t) => [
      kf(t, [[0, 0], [0.15, -8], [0.6, 0]]),
      0,
      0,
    ]),
    upperLeg_R: track(times, (t) => [
      kf(t, [[0, 0], [0.15, 10], [0.6, 0]]),
      0,
      0,
    ]),
  };
  const clip = makeClip('Hurt', duration, fps, tracks);
  assertTravel(clip, profile, { hips: 0.05 });
  return clip;
}

// ---------------------------------------------------------------------------
// Death — ngã ngửa rồi nằm yên, 1.5 s, 1 lần.
// Hips xoay -78° + hạ xuống 0.16 m trong 0–1.0 s, 0.5 s cuối đứng yên hẳn.
// ---------------------------------------------------------------------------
export function buildDeathClip(profile, { fps = 30 } = {}) {
  const duration = 1.5;
  const times = timesFor(duration, fps);
  const hipY0 = hipY(profile);
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [
        kf(t, [[0, 0], [0.5, -20], [1.0, -78], [1.5, -78]]),
        0,
        0,
      ],
      (t) => [0, kf(t, [[0, hipY0], [0.5, hipY0 - 0.25], [1.0, 0.16], [1.5, 0.16]]), 0],
    ),
    chest: track(times, (t) => [
      kf(t, [[0, 0], [1.0, -8], [1.5, -8]]),
      0,
      0,
    ]),
    head: track(times, (t) => [
      kf(t, [[0, 0], [1.0, 10], [1.5, 10]]),
      0,
      0,
    ]),
    upperLeg_L: track(times, (t) => [
      kf(t, [[0, 0], [1.0, 8], [1.5, 8]]),
      0,
      0,
    ]),
    upperLeg_R: track(times, (t) => [
      kf(t, [[0, 0], [1.0, 8], [1.5, 8]]),
      0,
      0,
    ]),
    lowerLeg_L: track(times, (t) => [
      kf(t, [[0, 5], [1.0, 25], [1.5, 25]]),
      0,
      0,
    ]),
    lowerLeg_R: track(times, (t) => [
      kf(t, [[0, 5], [1.0, 25], [1.5, 25]]),
      0,
      0,
    ]),
    shoulder_L: track(times, (t) => [
      0,
      0,
      kf(t, [[0, 0], [1.0, 35], [1.5, 35]]),
    ]),
    shoulder_R: track(times, (t) => [
      0,
      0,
      kf(t, [[0, 0], [1.0, -35], [1.5, -35]]),
    ]),
  };
  const clip = makeClip('Death', duration, fps, tracks);
  assertTravel(clip, profile, { hips: 0.3 });
  return clip;
}

export const CLIPS = {
  Attack: buildAttackClip,
  Thrust: buildThrustClip,
  Slash: buildSlashClip,
  Jump: buildJumpClip,
  Hurt: buildHurtClip,
  Death: buildDeathClip,
};

export function listClips() {
  return Object.keys(CLIPS);
}
