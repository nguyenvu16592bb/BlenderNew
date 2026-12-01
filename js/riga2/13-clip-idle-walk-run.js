// 13-clip-idle-walk-run.js
// RIGA 2.0 — Clip PROCEDURAL di chuyển cho humanoid 2 chân: Idle / Walk / Run.
// Mọi clip tự sinh bằng sin/cos theo phase — KHÔNG phải mocap.
// ES module thuần: không DOM, không import three.
// Mỗi clip export buildXxxClip(profile, {fps}) + CLIPS + listClips,
// theo đúng schema CLIP thuần trong CONTRACT.md:
//   buildClip(profile, {fps}) => {name, duration, fps, procedural:true,
//     tracks:{ bone:{ times, rotationsDeg, positions? } }}
//   - times bắt đầu 0, đủ mẫu round(duration*fps)+1, số hữu hạn.
//   - clip lặp (Idle/Walk/Run): mẫu cuối ≈ mẫu đầu (< 2°).
//   - positions chỉ có ở hips khi có root motion dọc (bob / bay).
//
// GIỚI HẠN (thật):
// - Walk/Run đi tại chỗ (không có root motion tiến +Z): muốn di chuyển thật
//   thì game logic phải tự dịch root theo hướng mặt.
// - Run: pha bay chỉ xấp xỉ bằng hips nhấc lên + 2 chân co lại; KHÔNG có
//   ground-contact solver nên bàn chân có thể sượt đất nhẹ ở tốc độ cao.
// - Idle: bàn chân gần như đứng yên theo thiết kế (weight-shift qua xoay
//   hông, dao động ~0.06 m) — mắt cá chưa bù xoay hông.
// - Biên độ bước lấy theo profile.proportions.legRatio (chân dài bước dài),
//   tay vung ngược pha chân cùng bên.

const TAU = Math.PI * 2;
const D2R = Math.PI / 180;

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

function timesFor(duration, fps) {
  const n = Math.round(duration * fps) + 1;
  const times = new Array(n);
  for (let i = 0; i < n; i++) times[i] = i / fps;
  times[n - 1] = duration;
  return times;
}

// track chỉ xoay: fn(t) => [rx, ry, rz] độ, thứ tự XYZ.
function track(times, fn) {
  const rotationsDeg = new Array(times.length);
  for (let i = 0; i < times.length; i++) {
    const r = fn(times[i]);
    rotationsDeg[i] = [+r[0].toFixed(4), +r[1].toFixed(4), +r[2].toFixed(4)];
  }
  return { times, rotationsDeg };
}

// track xoay + vị trí tuyệt đối (chỉ dùng cho hips / root motion).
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
// vị trí con = vị trí cha + R_cha * pos_con (pos là offset T-pose).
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
    depth.set(b.name, 0); // chống vòng lặp parent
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
        world.set(b.name, {
          pos: [
            p.pos[0] + matVec(p.R, b.pos || [0, 0, 0])[0],
            p.pos[1] + matVec(p.R, b.pos || [0, 0, 0])[1],
            p.pos[2] + matVec(p.R, b.pos || [0, 0, 0])[2],
          ],
          R: matMul(p.R, R),
        });
      }
    }
    const w = world.get(boneName);
    out[i] = w ? w.pos : null;
  }
  return out;
}

// Độ di chuyển lớn nhất của 1 xương so với frame đầu (m). Dùng để phát hiện
// limb-dead: clip phải cử động tay/chân mà travel ≈ 0 là FAIL.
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

// Biên độ vung chân/tay theo tỉ lệ cơ thể (chân dài thì bước dài hơn).
function legSwingAmp(profile) {
  const lr = profile.proportions?.legRatio ?? 0.53;
  return clamp(28 * (lr / 0.53), 22, 36);
}
function armSwingAmp(profile) {
  const ar = profile.proportions?.armRatio ?? 0.44;
  return clamp(25 * (ar / 0.44), 18, 32);
}

// ---------------------------------------------------------------------------
// Idle — 2.4 s, lặp. Thở ngực, đu tay nhẹ, weight-shift qua hông.
// ---------------------------------------------------------------------------
export function buildIdleClip(profile, { fps = 30 } = {}) {
  const duration = 2.4;
  const times = timesFor(duration, fps);
  const p = (t) => (TAU * t) / duration;
  const hipY0 = hipY(profile);
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [0.8 * Math.sin(p(t)), 0, 4 * Math.sin(p(t))],
      (t) => [0, hipY0 + 0.006 * Math.sin(2 * p(t)), 0],
    ),
    spine: track(times, (t) => [1.2 * Math.sin(p(t)), 0, 0]),
    chest: track(times, (t) => [2.5 * Math.sin(p(t)), 2 * Math.sin(p(t)), 0]),
    head: track(times, (t) => [1.5 * Math.sin(p(t) + 0.6), 3 * Math.sin(p(t)), 0]),
    shoulder_L: track(times, (t) => [0, -8 * Math.sin(p(t)), 2 * Math.sin(p(t))]),
    shoulder_R: track(times, (t) => [0, 8 * Math.sin(p(t)), -2 * Math.sin(p(t))]),
    lowerArm_L: track(times, (t) => [0, 0, 4 + 3 * Math.sin(p(t) + 0.5)]),
    lowerArm_R: track(times, (t) => [0, 0, -(4 + 3 * Math.sin(p(t) + 0.5))]),
  };
  const clip = makeClip('Idle', duration, fps, tracks);
  assertTravel(clip, profile, { hand_L: 0.05, hand_R: 0.05, foot_L: 0.05, foot_R: 0.05 });
  assertLoop(clip);
  return clip;
}

// ---------------------------------------------------------------------------
// Walk — 1.2 s / 1 chu kỳ chân, lặp. Tay đánh ngược pha chân cùng bên,
// hông lắc + xoay nhẹ, bob 2 lần / chu kỳ.
// Chân trước = rx âm (chân dọc -Y, xoay quanh X âm đưa về +Z).
// Tay trái (dọc +X ở T-pose) đưa về trước = ry âm.
// ---------------------------------------------------------------------------
export function buildWalkClip(profile, { fps = 30 } = {}) {
  const duration = 1.2;
  const times = timesFor(duration, fps);
  const p = (t) => (TAU * t) / duration;
  const hipY0 = hipY(profile);
  const A = legSwingAmp(profile);
  const Aarm = armSwingAmp(profile);
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [1.5 * Math.sin(2 * p(t)), 5 * Math.sin(p(t)), 3 * Math.sin(p(t))],
      (t) => [0, hipY0 + 0.015 * ((1 - Math.cos(2 * p(t))) / 2), 0],
    ),
    spine: track(times, (t) => [2 * Math.sin(p(t)), 0, 0]),
    chest: track(times, (t) => [1 * Math.sin(p(t)), -4 * Math.sin(p(t)), 0]),
    head: track(times, (t) => [0, -3 * Math.sin(p(t)), 0]),
    upperLeg_L: track(times, (t) => [-A * Math.sin(p(t)), 0, 0]),
    upperLeg_R: track(times, (t) => [-A * Math.sin(p(t) + Math.PI), 0, 0]),
    lowerLeg_L: track(times, (t) => [14 + 14 * Math.sin(p(t) + 2.2), 0, 0]),
    lowerLeg_R: track(times, (t) => [14 + 14 * Math.sin(p(t) + Math.PI + 2.2), 0, 0]),
    foot_L: track(times, (t) => [8 * Math.sin(p(t) + 0.8), 0, 0]),
    foot_R: track(times, (t) => [8 * Math.sin(p(t) + Math.PI + 0.8), 0, 0]),
    shoulder_L: track(times, (t) => [0, Aarm * Math.sin(p(t)), 0]),
    shoulder_R: track(times, (t) => [0, -Aarm * Math.sin(p(t)), 0]),
    lowerArm_L: track(times, (t) => [0, 0, 10 + 6 * Math.sin(p(t) + 1.0)]),
    lowerArm_R: track(times, (t) => [0, 0, -(10 + 6 * Math.sin(p(t) + Math.PI + 1.0))]),
  };
  const clip = makeClip('Walk', duration, fps, tracks);
  assertTravel(clip, profile, { hand_L: 0.05, hand_R: 0.05, foot_L: 0.05, foot_R: 0.05 });
  assertLoop(clip);
  return clip;
}

// ---------------------------------------------------------------------------
// Run — 1.0 s / 1 chu kỳ, lặp. Biên độ lớn hơn Walk, 2 pha bay / chu kỳ
// (hips nhấc lên 2 lần, 2 chân co lại) — xem giới hạn ở header.
// ---------------------------------------------------------------------------
export function buildRunClip(profile, { fps = 30 } = {}) {
  const duration = 1.0;
  const times = timesFor(duration, fps);
  const p = (t) => (TAU * t) / duration;
  const hipY0 = hipY(profile);
  const A = clamp(legSwingAmp(profile) * 1.6, 34, 55);
  const Aarm = clamp(armSwingAmp(profile) * 1.6, 30, 48);
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [3 * Math.sin(2 * p(t)), 8 * Math.sin(p(t)), 4 * Math.sin(p(t))],
      (t) => [0, hipY0 + 0.045 * ((1 - Math.cos(2 * p(t))) / 2), 0],
    ),
    spine: track(times, (t) => [4 * Math.sin(p(t)), 0, 0]),
    chest: track(times, (t) => [6 * Math.sin(p(t)), -6 * Math.sin(p(t)), 0]),
    head: track(times, (t) => [2 * Math.sin(p(t)), -4 * Math.sin(p(t)), 0]),
    upperLeg_L: track(times, (t) => [-A * Math.sin(p(t)), 0, 0]),
    upperLeg_R: track(times, (t) => [-A * Math.sin(p(t) + Math.PI), 0, 0]),
    lowerLeg_L: track(times, (t) => [30 + 30 * Math.sin(p(t) + 2.4), 0, 0]),
    lowerLeg_R: track(times, (t) => [30 + 30 * Math.sin(p(t) + Math.PI + 2.4), 0, 0]),
    foot_L: track(times, (t) => [12 * Math.sin(p(t) + 0.8), 0, 0]),
    foot_R: track(times, (t) => [12 * Math.sin(p(t) + Math.PI + 0.8), 0, 0]),
    shoulder_L: track(times, (t) => [0, Aarm * Math.sin(p(t)), 0]),
    shoulder_R: track(times, (t) => [0, -Aarm * Math.sin(p(t)), 0]),
    lowerArm_L: track(times, (t) => [0, 0, 35 + 15 * Math.sin(p(t) + 1.0)]),
    lowerArm_R: track(times, (t) => [0, 0, -(35 + 15 * Math.sin(p(t) + Math.PI + 1.0))]),
  };
  const clip = makeClip('Run', duration, fps, tracks);
  assertTravel(clip, profile, { hand_L: 0.05, hand_R: 0.05, foot_L: 0.05, foot_R: 0.05 });
  assertLoop(clip);
  return clip;
}

export const CLIPS = {
  Idle: buildIdleClip,
  Walk: buildWalkClip,
  Run: buildRunClip,
};

export function listClips() {
  return Object.keys(CLIPS);
}
