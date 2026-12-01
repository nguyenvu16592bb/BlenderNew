// 55-motion-cleanup.js — RIGA 2.2 (nhóm C)
// Motion cleanup ĐO ĐƯỢC cho clip thuần (procedural hoặc mocap JSON):
// jitter removal (One Euro / median), smoothing (Catmull-Rom, module 18),
// foot locking (bù root-motion), missing-frame recovery.
// MỌI hàm trả số đo trước/sau: jitter (độ), foot slide (m), số frame đã sửa.
// ES module thuần: không DOM, không import three, không mutate input
// (mọi hàm clone clip trước khi sửa). Import catmullRomSmooth + smoothClip
// từ 18, footSlideEstimate + travelDistance từ 20 (theo convention
// import chéo 08<-07, 27b<-07/08).
//
// Giới hạn thật:
// - Foot lock ở đây là BÙ ROOT-MOTION (dịch hips x/z để bàn chân đang chạm
//   đất đứng yên), KHÔNG phải IK chân — chỉ sửa được slide do root trôi
//   (2 chân cùng trôi, vd mocap root drift); slide do bản thân bước chân
//   (Walk tại chỗ) thì bù thử sẽ làm tệ hơn và lockFeet TỰ REVERT về clip
//   gốc (applied:false, ghi rõ lý do) thay vì trả clip tệ hơn.
// - Jitter đo bằng độ lệch góc trung bình/cực đại giữa 2 frame kề —
//   clip procedural mượt sẵn sẽ có jitter thấp ngay từ đầu (reduction
//   nhỏ là đúng, không phải lỗi); jitter thật chỉ thấy rõ trên clip mocap.
// - One Euro / median chỉ làm mượt NHIỄU NHỎ; dao động lớn (biến dạng
//   khớp, foot slide dài) thì cần sửa motion, không sửa được bằng lọc.

import { catmullRomSmooth, smoothClip } from './18-smoothing-secondary.js';
import { footSlideEstimate, travelDistance } from './20-validate-deform.js';

const D2R = Math.PI / 180;

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function cloneClip(clip) {
  const tracks = {};
  for (const [name, tr] of Object.entries(clip?.tracks ?? {})) {
    const nt = { times: [...(tr.times ?? [])], rotationsDeg: (tr.rotationsDeg ?? []).map((r) => [...r]) };
    if (Array.isArray(tr.positions)) nt.positions = tr.positions.map((p) => [...p]);
    tracks[name] = nt;
  }
  return { name: clip?.name ?? 'Clip', duration: clip?.duration ?? 0,
    fps: clip?.fps ?? 30, procedural: clip?.procedural ?? true,
    ...(clip?.mocap ? { mocap: true } : {}), tracks };
}
function hipY(profile) {
  const hips = (profile?.bones ?? []).find((b) => b.name === 'hips');
  if (hips && Array.isArray(hips.pos)) return hips.pos[1];
  return (profile?.proportions?.legRatio ?? 0.53) * (profile?.heightM ?? 1.8);
}

// --- FK tối giản (bản sao theo convention 13/14 — chỉ phục vụ đo) ----------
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
function fkPositions(profile, clip, boneName) {
  const bones = sortedBones(profile);
  const k = Object.keys(clip.tracks)[0];
  const n = k ? clip.tracks[k].times.length : 0;
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    const world = new Map();
    for (const b of bones) {
      const tr = clip.tracks[b.name];
      const rot = tr && tr.rotationsDeg[i] ? tr.rotationsDeg[i] : [0, 0, 0];
      const R = eulerMatXYZ(rot);
      if (!b.parent || !world.has(b.parent)) {
        let pos = b.pos ? [...b.pos] : [0, 0, 0];
        if (b.name === 'hips' && tr && tr.positions && tr.positions[i]) pos = [...tr.positions[i]];
        world.set(b.name, { pos, R });
      } else {
        const p = world.get(b.parent);
        const off = matVec(p.R, b.pos || [0, 0, 0]);
        world.set(b.name, { pos: [p.pos[0] + off[0], p.pos[1] + off[1], p.pos[2] + off[2]], R: matMul(p.R, R) });
      }
    }
    const w = world.get(boneName);
    out[i] = w ? w.pos : null;
  }
  return out;
}

// ---------------------------------------------------------------------------
// 1. Đo jitter: độ lệch góc trung bình/cực đại giữa 2 frame kề (độ)
// ---------------------------------------------------------------------------
export function measureJitter(clip) {
  const perBone = {};
  let sum = 0, count = 0, max = 0;
  for (const [bone, tr] of Object.entries(clip?.tracks ?? {})) {
    const rots = tr.rotationsDeg ?? [];
    let bSum = 0, bCount = 0, bMax = 0;
    for (let i = 1; i < rots.length; i++) {
      const d = Math.hypot(...rots[i].map((v, k) => v - rots[i - 1][k]));
      bSum += d; bCount += 1; if (d > bMax) bMax = d;
    }
    perBone[bone] = { meanStepDeg: bCount ? +(bSum / bCount).toFixed(4) : 0,
      maxStepDeg: +bMax.toFixed(4), frames: rots.length };
    sum += bSum; count += bCount; if (bMax > max) max = bMax;
  }
  return { perBone, meanStepDeg: count ? +(sum / count).toFixed(4) : 0,
    maxStepDeg: +max.toFixed(4),
    note: 'Jitter = bước góc trung bình/cực đại giữa 2 frame kề (độ).' };
}

// ---------------------------------------------------------------------------
// 2. Lọc One Euro (1D) + median — primitive xuất ra để test trực tiếp
// ---------------------------------------------------------------------------
export function oneEuroFilter(values, { freq = 30, minCutoff = 1.0, beta = 0.0, dCutoff = 1.0 } = {}) {
  const alpha = (cutoff) => {
    const tau = 1 / (2 * Math.PI * cutoff);
    const te = 1 / freq;
    return 1 / (1 + tau / te);
  };
  let xPrev = null, dxPrev = 0, xFilt = null;
  return values.map((x) => {
    if (xPrev === null) { xPrev = x; xFilt = x; return x; }
    const dx = (x - xPrev) * freq;
    const aD = alpha(dCutoff);
    dxPrev = aD * dx + (1 - aD) * dxPrev;
    const cutoff = minCutoff + beta * Math.abs(dxPrev);
    const a = alpha(cutoff);
    xFilt = a * x + (1 - a) * xFilt;
    xPrev = x;
    return xFilt;
  });
}
export function medianFilter(values, window = 3) {
  const half = Math.floor(window / 2);
  return values.map((_, i) => {
    const slice = [];
    for (let k = Math.max(0, i - half); k <= Math.min(values.length - 1, i + half); k++) slice.push(values[k]);
    slice.sort((a, b) => a - b);
    return slice[Math.floor(slice.length / 2)];
  });
}

// ---------------------------------------------------------------------------
// 3. Jitter removal trên clip (One Euro mặc định, hoặc median)
// ---------------------------------------------------------------------------
export function removeJitter(clip, { method = 'one-euro', freq = null, minCutoff = 1.0, beta = 0.05, window = 3 } = {}) {
  if (method !== 'one-euro' && method !== 'median') {
    throw new Error(`removeJitter: method phải là 'one-euro' hoặc 'median', nhận được ${method}.`);
  }
  const before = measureJitter(clip);
  const out = cloneClip(clip);
  const f = freq ?? clip.fps ?? 30;
  for (const tr of Object.values(out.tracks)) {
    for (let k = 0; k < 3; k++) {
      const series = tr.rotationsDeg.map((r) => r[k]);
      const filtered = method === 'one-euro'
        ? oneEuroFilter(series, { freq: f, minCutoff, beta })
        : medianFilter(series, window);
      tr.rotationsDeg.forEach((r, i) => { r[k] = +filtered[i].toFixed(4); });
    }
    if (tr.positions) {
      for (let k = 0; k < 3; k++) {
        const series = tr.positions.map((p) => p[k]);
        const filtered = method === 'one-euro'
          ? oneEuroFilter(series, { freq: f, minCutoff, beta })
          : medianFilter(series, window);
        tr.positions.forEach((p, i) => { p[k] = +filtered[i].toFixed(5); });
      }
    }
  }
  const after = measureJitter(out);
  const reductionPct = before.meanStepDeg > 0
    ? +((1 - after.meanStepDeg / before.meanStepDeg) * 100).toFixed(1) : 0;
  return { clip: out, method, before, after, reductionPct,
    note: `Jitter trung bình ${before.meanStepDeg}° -> ${after.meanStepDeg}° (giảm ${reductionPct}%).` };
}

// ---------------------------------------------------------------------------
// 4. Smoothing (Catmull-Rom, module 18) có đo trước/sau
// ---------------------------------------------------------------------------
export function smoothClipMeasured(clip, { passes = 1, strength = 1 } = {}) {
  const before = measureJitter(clip);
  const sm = smoothClip(clip);
  // smoothClip của 18 không nhận passes/strength — áp catmullRomSmooth
  // trực tiếp khi cần nhiều pass hơn (giữ nguyên 1 pass mặc định).
  let out = sm;
  if (passes > 1 || strength !== 1) {
    out = cloneClip(clip);
    for (let pass = 0; pass < passes; pass++) {
      for (const tr of Object.values(out.tracks)) {
        tr.rotationsDeg = catmullRomSmooth(tr.rotationsDeg, tr.times, { strength, passes: 1 });
        if (tr.positions) tr.positions = catmullRomSmooth(tr.positions, tr.times, { strength, passes: 1 });
      }
    }
  }
  const after = measureJitter(out);
  const reductionPct = before.meanStepDeg > 0
    ? +((1 - after.meanStepDeg / before.meanStepDeg) * 100).toFixed(1) : 0;
  return { clip: out, passes, strength, before, after, reductionPct,
    note: `Smoothing Catmull-Rom: jitter ${before.meanStepDeg}° -> ${after.meanStepDeg}° (giảm ${reductionPct}%).` };
}

// ---------------------------------------------------------------------------
// 5. Foot slide + foot locking (bù root-motion)
// ---------------------------------------------------------------------------
export function detectFootSlide(clip, profile, { groundY = 0.08, footBones = ['foot_L', 'foot_R'] } = {}) {
  const perFoot = {};
  let totalSlide = 0, totalGround = 0, maxStep = 0, frames = 0;
  for (const foot of footBones) {
    const pos = fkPositions(profile, clip, foot).filter(Boolean);
    frames = Math.max(frames, pos.length);
    const est = footSlideEstimate(pos, { groundY });
    perFoot[foot] = { slideM: +est.slideM.toFixed(4), groundFrames: est.groundFrames,
      totalFrames: est.totalFrames, maxGroundStepM: +est.maxGroundStepM.toFixed(4),
      travelM: +travelDistance(pos).toFixed(4) };
    totalSlide += est.slideM; totalGround += est.groundFrames;
    maxStep = Math.max(maxStep, est.maxGroundStepM);
  }
  return { perFoot, totalSlideM: +totalSlide.toFixed(4), groundFrames: totalGround,
    maxGroundStepM: +maxStep.toFixed(4), frames,
    note: 'Slide = quãng đường ngang (XZ) khi bàn chân sát đất (y <= groundY + 0.05 m).' };
}
export function lockFeet(clip, profile, { groundY = 0.08, footBones = ['foot_L', 'foot_R'] } = {}) {
  const before = detectFootSlide(clip, profile, { groundY, footBones });
  const out = cloneClip(clip);
  const n = Object.keys(out.tracks).length ? out.tracks[Object.keys(out.tracks)[0]].times.length : 0;
  if (!out.tracks.hips) throw new Error('lockFeet: clip cần track hips.');
  if (!out.tracks.hips.positions) {
    const y0 = hipY(profile);
    out.tracks.hips.positions = out.tracks.hips.times.map(() => [0, +y0.toFixed(5), 0]);
  }
  // Vị trí chân gốc (chưa bù) theo frame, tính 1 lần từ FK.
  const base = {};
  for (const foot of footBones) base[foot] = fkPositions(profile, out, foot);
  const inContact = (foot, i) => {
    const p = base[foot][i];
    return p && p[1] <= groundY + 0.05;
  };
  // hips gốc (để cộng bù từ đầu mỗi frame — không cộng gấp đôi).
  const orig = out.tracks.hips.positions.map((p) => [...p]);
  const offset = [0, 0]; // bù x/z tích luỹ vào hips
  const anchor = {}; // foot -> [x, z] điểm đặt chân khi vừa chạm đất
  let lockedFrames = 0;
  for (let i = 0; i < n; i++) {
    for (const foot of footBones) {
      if (!inContact(foot, i)) { delete anchor[foot]; continue; }
      // Chân dịch gần đúng bằng hips (bỏ qua coupling xoay hips nhỏ):
      // vị trí chân hiện tại ≈ base + offset đang có.
      const cur = [base[foot][i][0] + offset[0], base[foot][i][2] + offset[1]];
      if (!anchor[foot]) { anchor[foot] = cur; continue; }
      const dx = anchor[foot][0] - cur[0];
      const dz = anchor[foot][1] - cur[1];
      if (Math.abs(dx) + Math.abs(dz) > 1e-9) {
        offset[0] += dx; offset[1] += dz;
        lockedFrames += 1;
      }
    }
    out.tracks.hips.positions[i] = [
      +(orig[i][0] + offset[0]).toFixed(5),
      orig[i][1],
      +(orig[i][2] + offset[1]).toFixed(5),
    ];
  }
  const after = detectFootSlide(out, profile, { groundY, footBones });
  const improved = after.totalSlideM <= before.totalSlideM;
  if (!improved) {
    // Bù root-motion chỉ sửa được slide do root trôi (2 chân cùng trôi);
    // slide do bản thân bước chân (vd Walk tại chỗ, chân vung trong khi
    // "chạm đất" theo ngưỡng Y) thì bù làm tệ hơn — KHÔNG áp, trả clip gốc.
    return { clip, applied: false, before, after: before, lockedFrames: 0,
      slideReductionM: 0,
      note: `Foot lock KHÔNG áp: bù thử làm slide tăng ${before.totalSlideM} m -> ${after.totalSlideM} m (slide do bước chân, không phải root trôi) — trả clip gốc.` };
  }
  return { clip: out, applied: true, before, after, lockedFrames,
    slideReductionM: +(before.totalSlideM - after.totalSlideM).toFixed(4),
    note: `Foot slide ${before.totalSlideM} m -> ${after.totalSlideM} m (bù root-motion, ${lockedFrames} frame đã khoá).` };
}

// ---------------------------------------------------------------------------
// 6. Missing frame recovery — điền mẫu thiếu theo lưới fps
// ---------------------------------------------------------------------------
export function recoverMissingFrames(clip, { fps = null } = {}) {
  const f = fps ?? clip.fps ?? 30;
  const out = cloneClip(clip);
  const gaps = [];
  let filled = 0;
  for (const tr of Object.values(out.tracks)) {
    const times = tr.times;
    const newTimes = [times[0]];
    const newRots = [tr.rotationsDeg[0]];
    const newPos = tr.positions ? [tr.positions[0]] : null;
    for (let i = 1; i < times.length; i++) {
      const gap = times[i] - times[i - 1];
      const steps = Math.round(gap * f);
      if (steps > 1) {
        gaps.push({ afterTime: times[i - 1], beforeTime: times[i], missing: steps - 1 });
        for (let s = 1; s < steps; s++) {
          const u = s / steps;
          newTimes.push(+(times[i - 1] + gap * u).toFixed(4));
          newRots.push(tr.rotationsDeg[i - 1].map((v, k) => +(v + (tr.rotationsDeg[i][k] - v) * u).toFixed(4)));
          if (newPos) newPos.push(tr.positions[i - 1].map((v, k) => +(v + (tr.positions[i][k] - v) * u).toFixed(5)));
          filled += 1;
        }
      }
      newTimes.push(times[i]);
      newRots.push([...tr.rotationsDeg[i]]);
      if (newPos) newPos.push([...tr.positions[i]]);
    }
    tr.times = newTimes;
    tr.rotationsDeg = newRots;
    if (newPos) tr.positions = newPos;
  }
  return { clip: out, filled, gaps,
    note: `Đã điền ${filled} mẫu thiếu (nội suy tuyến tính theo lưới ${f} fps); ${gaps.length} khoảng trống.` };
}

// ---------------------------------------------------------------------------
// 7. Pipeline: recover -> de-jitter -> smooth -> foot lock (đo từng bước)
// ---------------------------------------------------------------------------
export function cleanupClip(clip, profile, opts = {}) {
  const { jitterMethod = 'one-euro', smoothPasses = 1, footLock = true,
    groundY = 0.08, recoverFrames = true } = opts;
  const report = { input: { frames: clip.tracks[Object.keys(clip.tracks)[0]]?.times.length ?? 0,
    jitter: measureJitter(clip) } };
  let cur = cloneClip(clip);
  if (recoverFrames) {
    const r = recoverMissingFrames(cur);
    cur = r.clip;
    report.recoveredFrames = r;
  }
  const j = removeJitter(cur, { method: jitterMethod });
  cur = j.clip;
  report.jitterRemoval = { method: jitterMethod, before: j.before, after: j.after, reductionPct: j.reductionPct };
  const s = smoothClipMeasured(cur, { passes: smoothPasses });
  cur = s.clip;
  report.smoothing = { before: s.before, after: s.after, reductionPct: s.reductionPct };
  if (footLock) {
    const l = lockFeet(cur, profile, { groundY });
    cur = l.clip;
    report.footLock = { applied: l.applied, before: l.before, after: l.after,
      lockedFrames: l.lockedFrames, slideReductionM: l.slideReductionM, note: l.note };
  }
  report.output = { frames: cur.tracks[Object.keys(cur.tracks)[0]]?.times.length ?? 0,
    jitter: measureJitter(cur),
    footSlide: footLock ? detectFootSlide(cur, profile, { groundY }) : null };
  return { clip: cur, report };
}
