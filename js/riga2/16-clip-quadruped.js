// 16-clip-quadruped.js
// RIGA 2.0 — Clip PROCEDURAL cho quadruped (4 chân): Gallop (phi nước đại,
// lặp) / Pounce (chồm vồ, 1 lần) / WalkQuadruped (đi 4 chân, lặp).
// Mọi clip tự sinh bằng sin/cos theo phase hoặc keyframe smoothstep —
// KHÔNG phải mocap.
// ES module thuần: không DOM, không import three.
// Mỗi clip export buildXxxClip(profile, {fps}) + CLIPS + listClips,
// theo đúng schema CLIP thuần trong CONTRACT.md:
//   buildClip(profile, {fps}) => {name, duration, fps, procedural:true,
//     tracks:{ bone:{ times, rotationsDeg, positions? } }}
//   - times bắt đầu 0, đủ mẫu round(duration*fps)+1, số hữu hạn.
//   - clip lặp (Gallop/WalkQuadruped): mẫu cuối ≈ mẫu đầu (< 2°).
//   - positions chỉ có ở hips khi có root motion dọc (bob / bay / vồ).
//
// Chân được phát hiện tự động từ profile: upperLeg_<suffix> (+ lowerLeg_,
// foot_ cùng suffix). Hậu tố chuẩn: FL/FR/BL/BR; fallback L/R, F/B, hoặc
// xen kẽ theo thứ tự nếu hậu tố lạ.
// Pha chân (tính theo chu kỳ):
//   - Gallop (rotary): FL 0, FR 0.08, BL 0.5, BR 0.58 — chân trước gom
//     nhóm, chân sau gom nhóm, có pha bay (hips nhấc 1 lần / chu kỳ).
//   - Walk: FL 0, BR 0.25, FR 0.5, BL 0.75 (lateral sequence).
//   - Pounce: 4 chân cùng lúc (cúi → bật → đáp).
//
// GIỚI HẠN (thật):
// - KHÔNG có ground-contact solver: bàn chân có thể trượt / xuyên đất nhẹ,
//   nhất là ở Gallop (foot-slide là giới hạn đã biết của procedural).
// - Gallop: pha bay chỉ xấp xỉ bằng hips nhấc lên + 4 chân co lại; cột sống
//   gập–duỗi bằng sin, không mô phỏng lực thật.
// - Pounce: quỹ đạo vồ là keyframe smoothstep, không phải parabola vật lý;
//   không có va chạm với con mồi.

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

// Các chuỗi chân: ưu tiên profile.ikChains (nguồn chuẩn theo CONTRACT:
// leg_FL/FR/BL/BR -> mid/end/effector). Fallback: upperLeg_<suffix> và
// (front|hind)UpperLeg_<suffix> (quadruped thật dùng front/hindUpperLeg_*,
// regex cũ /^upperLeg_/" bỏ sót nên Gallop từng không có track chân nào).
function legChains(profile) {
  const chains = [];
  const ik = profile.ikChains || {};
  for (const [id, ch] of Object.entries(ik)) {
    if (!/leg/i.test(id) || !ch || typeof ch !== 'object') continue;
    const upper = ch.mid;
    if (!upper || !hasBone(profile, upper)) continue;
    const suffix = id.replace(/^leg_?/i, '') || id;
    chains.push({ suffix, upper, lower: ch.end, foot: ch.effector });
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
      // Không tiền tố: lowerLeg_/foot_ (chữ thường, như profile giả của test);
      // có tiền tố front/hind: frontLowerLeg_/frontFoot_ (chữ hoa F).
      lower: prefix ? `${prefix}LowerLeg_${s}` : `lowerLeg_${s}`,
      foot: prefix ? `${prefix}Foot_${s}` : `foot_${s}`,
    });
  }
  return chains;
}

function isFrontLeg(suffix) {
  return suffix === 'FL' || suffix === 'FR' || suffix === 'F' || suffix === 'L';
}

const GALLOP_PHASE = { FL: 0, FR: 0.08, BL: 0.5, BR: 0.58, L: 0, R: 0.5, F: 0, B: 0.5 };
const WALK_PHASE = { FL: 0, FR: 0.5, BL: 0.75, BR: 0.25, L: 0, R: 0.5, F: 0, B: 0.5 };

function phaseOf(suffix, table, index) {
  if (suffix in table) return table[suffix];
  return (index % 2) * 0.5; // hậu tố lạ: xen kẽ theo thứ tự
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
// Gallop — phi nước đại, 1.0 s, lặp. Cột sống gập–duỗi, 1 pha bay / chu kỳ.
// ---------------------------------------------------------------------------
export function buildGallopClip(profile, { fps = 30 } = {}) {
  const duration = 1.0;
  const times = timesFor(duration, fps);
  const hipY0 = hipY(profile);
  const chains = legChains(profile);
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [4 * Math.sin((TAU * t) / duration), 0, 2 * Math.sin((TAU * t) / duration)],
      (t) => [0, hipY0 + 0.05 * ((1 - Math.cos((TAU * t) / duration)) / 2), 0],
    ),
    spine: track(times, (t) => [10 * Math.sin((TAU * t) / duration - 0.6), 0, 0]),
    chest: track(times, (t) => [6 * Math.sin((TAU * t) / duration - 0.3), 0, 0]),
    neck: track(times, (t) => [-4 * Math.sin((TAU * t) / duration), 0, 0]),
    head: track(times, (t) => [-3 * Math.sin((TAU * t) / duration + 0.4), 0, 0]),
  };
  chains.forEach((ch, i) => {
    const phase = phaseOf(ch.suffix, GALLOP_PHASE, i);
    const p = (t) => (TAU * t) / duration - TAU * phase;
    tracks[ch.upper] = track(times, (t) => [-34 * Math.sin(p(t)), 0, 0]);
    if (hasBone(profile, ch.lower)) {
      tracks[ch.lower] = track(times, (t) => [20 + 22 * Math.sin(p(t) + 1.3), 0, 0]);
    }
    if (hasBone(profile, ch.foot)) {
      tracks[ch.foot] = track(times, (t) => [8 * Math.sin(p(t) + 0.7), 0, 0]);
    }
  });
  const clip = makeClip('Gallop', duration, fps, tracks);
  const need = {};
  for (const ch of chains) need[ch.foot] = 0.05;
  assertTravel(clip, profile, need);
  assertLoop(clip);
  return clip;
}

// ---------------------------------------------------------------------------
// Pounce — chồm vồ, 1.1 s, 1 lần.
// Cúi 0–0.35 s → bật (đỉnh ~0.6 s, hips +0.38 m, chân trước vươn) → đáp.
// ---------------------------------------------------------------------------
export function buildPounceClip(profile, { fps = 30 } = {}) {
  const duration = 1.1;
  const times = timesFor(duration, fps);
  const hipY0 = hipY(profile);
  const chains = legChains(profile);
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [kf(t, [[0, 0], [0.35, 6], [0.6, -6], [1.1, 0]]), 0, 0],
      (t) => [0, kf(t, [[0, hipY0], [0.35, hipY0 - 0.14], [0.6, hipY0 + 0.38], [0.85, hipY0 + 0.1], [1.1, hipY0]]), kf(t, [[0, 0], [0.6, 0.12], [1.1, 0.18]])],
    ),
    spine: track(times, (t) => [
      kf(t, [[0, 0], [0.35, 14], [0.6, -8], [0.85, 6], [1.1, 0]]),
      0,
      0,
    ]),
    chest: track(times, (t) => [
      kf(t, [[0, 0], [0.35, 8], [0.6, -5], [1.1, 0]]),
      0,
      0,
    ]),
    neck: track(times, (t) => [
      kf(t, [[0, 0], [0.35, -6], [0.6, -12], [1.1, 0]]),
      0,
      0,
    ]),
    head: track(times, (t) => [
      kf(t, [[0, 0], [0.6, -8], [1.1, 0]]),
      0,
      0,
    ]),
  };
  for (const ch of chains) {
    const front = isFrontLeg(ch.suffix);
    tracks[ch.upper] = track(times, (t) => [
      kf(t, front
        ? [[0, 0], [0.35, 20], [0.6, -25], [0.75, -30], [0.9, 10], [1.1, 0]]
        : [[0, 0], [0.35, 22], [0.6, -10], [0.75, 5], [0.9, 15], [1.1, 0]]),
      0,
      0,
    ]);
    if (hasBone(profile, ch.lower)) {
      tracks[ch.lower] = track(times, (t) => [
        kf(t, [[0, 5], [0.35, 40], [0.6, 10], [0.75, 12], [0.9, 35], [1.1, 5]]),
        0,
        0,
      ]);
    }
    if (hasBone(profile, ch.foot)) {
      tracks[ch.foot] = track(times, (t) => [
        kf(t, [[0, 0], [0.35, -10], [0.6, 15], [0.9, -5], [1.1, 0]]),
        0,
        0,
      ]);
    }
  }
  const clip = makeClip('Pounce', duration, fps, tracks);
  const need = {};
  for (const ch of chains) need[ch.foot] = 0.05;
  assertTravel(clip, profile, need);
  return clip;
}

// ---------------------------------------------------------------------------
// WalkQuadruped — đi 4 chân, 1.4 s, lặp. Bước xen kẽ lateral sequence,
// cột sống lắc nhẹ, bob nhỏ.
// ---------------------------------------------------------------------------
export function buildWalkQuadrupedClip(profile, { fps = 30 } = {}) {
  const duration = 1.4;
  const times = timesFor(duration, fps);
  const hipY0 = hipY(profile);
  const chains = legChains(profile);
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [0, 0, 2 * Math.sin((TAU * t) / duration)],
      (t) => [0, hipY0 + 0.012 * ((1 - Math.cos(2 * (TAU * t) / duration)) / 2), 0],
    ),
    spine: track(times, (t) => [0, 3 * Math.sin((TAU * t) / duration), 0]),
    chest: track(times, (t) => [0, -2 * Math.sin((TAU * t) / duration), 0]),
    head: track(times, (t) => [2 * Math.sin((TAU * t) / duration), 0, 0]),
  };
  chains.forEach((ch, i) => {
    const phase = phaseOf(ch.suffix, WALK_PHASE, i);
    const p = (t) => (TAU * t) / duration - TAU * phase;
    tracks[ch.upper] = track(times, (t) => [-20 * Math.sin(p(t)), 0, 0]);
    if (hasBone(profile, ch.lower)) {
      tracks[ch.lower] = track(times, (t) => [10 + 10 * Math.sin(p(t) + 1.0), 0, 0]);
    }
    if (hasBone(profile, ch.foot)) {
      tracks[ch.foot] = track(times, (t) => [6 * Math.sin(p(t) + 0.7), 0, 0]);
    }
  });
  const clip = makeClip('WalkQuadruped', duration, fps, tracks);
  const need = {};
  for (const ch of chains) need[ch.foot] = 0.05;
  assertTravel(clip, profile, need);
  assertLoop(clip);
  return clip;
}

export const CLIPS = {
  Gallop: buildGallopClip,
  Pounce: buildPounceClip,
  WalkQuadruped: buildWalkQuadrupedClip,
};

export function listClips() {
  return Object.keys(CLIPS);
}
