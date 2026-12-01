// 54-text-anim.js — RIGA 2.2 (nhóm C)
// Text-to-animation MỞ RỘNG: prompt (Việt + Anh) -> clip PROCEDURAL có sẵn
// (module 13–17) + tham số. Đây KHÔNG phải model AI — kết quả ghi rõ
// procedural + confidence theo từ khoá khớp; từ khoá không khớp liệt kê
// ở unmatchedKeywords. Không backend, không API key, không eval.
// ES module thuần: không DOM, không import three. Import builder clip từ
// 13–17 (theo convention import chéo 08<-07, 27b<-07/08) + validateClip (20).
//
// Hai khoảng trống 13–17 chưa có builder nên 54 tự có builder procedural
// riêng (ghi rõ, cùng phong cách sin/keyframe như 13/14):
// - Dance: múa (không có trong 13–17; 37 cũng ghi "chỉ trả lựa chọn").
// - Kick: đá (không có trong 13–17; MOTION_CLIPS của 20 có tên 'kick'
//   nhưng chưa có builder). Cả hai đều tự kiểm travel + validate PASS.
// Prompt 'nằm' map sang Death: Death kết thúc nằm yên (nằm ngửa, hips
// y = 0.16 m) — đó là clip nằm duy nhất có sẵn; ghi rõ trong params.

import { buildIdleClip, buildWalkClip, buildRunClip } from './13-clip-idle-walk-run.js';
import {
  buildAttackClip, buildThrustClip, buildSlashClip,
  buildJumpClip, buildHurtClip, buildDeathClip,
} from './14-clip-attack.js';
import { buildSlamClip, buildRoarClip, buildTailSwipeClip } from './15-clip-monster.js';
import { buildGallopClip, buildPounceClip, buildWalkQuadrupedClip } from './16-clip-quadruped.js';
import { buildWaddleClip, buildReptileSlitherClip, buildSpiderWalkClip } from './17-clip-nonhuman.js';
import { validateClip } from './20-validate-deform.js';

export const SOURCE = 'procedural-13-17+54';

// Builders theo tên clip. profiles: kind nào dùng được builder đó.
export const CLIP_BUILDERS = Object.freeze({
  Idle: { fn: buildIdleClip, profiles: ['human', 'nonhuman', 'quadruped', 'monster'] },
  Walk: { fn: buildWalkClip, profiles: ['human', 'nonhuman'] },
  Run: { fn: buildRunClip, profiles: ['human', 'nonhuman'] },
  Attack: { fn: buildAttackClip, profiles: ['human', 'nonhuman'] },
  Thrust: { fn: buildThrustClip, profiles: ['human', 'nonhuman'] },
  Slash: { fn: buildSlashClip, profiles: ['human', 'nonhuman'] },
  Jump: { fn: buildJumpClip, profiles: ['human', 'nonhuman'] },
  Hurt: { fn: buildHurtClip, profiles: ['human', 'nonhuman'] },
  Death: { fn: buildDeathClip, profiles: ['human', 'nonhuman'] },
  Dance: { fn: buildDanceClip, profiles: ['human', 'nonhuman'] },
  Kick: { fn: buildKickClip, profiles: ['human', 'nonhuman'] },
  Slam: { fn: buildSlamClip, profiles: ['monster'] },
  Roar: { fn: buildRoarClip, profiles: ['monster'] },
  TailSwipe: { fn: buildTailSwipeClip, profiles: ['monster', 'nonhuman'] },
  Gallop: { fn: buildGallopClip, profiles: ['quadruped', 'nonhuman'] },
  Pounce: { fn: buildPounceClip, profiles: ['quadruped', 'nonhuman'] },
  WalkQuadruped: { fn: buildWalkQuadrupedClip, profiles: ['quadruped', 'nonhuman'] },
  Waddle: { fn: buildWaddleClip, profiles: ['nonhuman'] },
  ReptileSlither: { fn: buildReptileSlitherClip, profiles: ['nonhuman'] },
  SpiderWalk: { fn: buildSpiderWalkClip, profiles: ['nonhuman'] },
});

// Bảng từ khoá Việt + Anh -> clip. kind: nhóm động tác để UI lọc.
export const PROMPT_TABLE = Object.freeze([
  { clip: 'Attack', kind: 'martial-arts', keywords: ['đấm', 'punch', 'đánh', 'tấn công', 'attack', 'strike', 'hit', 'võ', 'kungfu', 'wushu', 'quyền', 'cước'], params: {} },
  { clip: 'Slash', kind: 'sword', keywords: ['chém', 'slash', 'cắt', 'cut', 'kiếm', 'sword', 'đao', 'gươm', 'đánh kiếm', 'vung kiếm'], params: { weapon: true } },
  { clip: 'Thrust', kind: 'sword', keywords: ['đâm', 'thrust', 'stab', 'xuyên', 'đâm kiếm'], params: { weapon: true } },
  { clip: 'Kick', kind: 'martial-arts', keywords: ['đá', 'kick', 'đá cao', 'đá xoay', 'đá chân'], params: { limb: 'leg' } },
  { clip: 'Run', kind: 'move', keywords: ['chạy', 'run', 'chạy nhanh', 'sprint', 'chạy bộ'], params: { speed: 1.5 } },
  { clip: 'Walk', kind: 'move', keywords: ['đi', 'walk', 'đi bộ', 'bước', 'dạo'], params: { speed: 1 } },
  { clip: 'Gallop', kind: 'move', keywords: ['phi', 'gallop', 'phi nước đại', 'ngựa'], params: {} },
  { clip: 'Waddle', kind: 'move', keywords: ['lạch bạch', 'waddle', 'chibi'], params: {} },
  { clip: 'Jump', kind: 'move', keywords: ['nhảy', 'jump', 'bật', 'leap', 'nhảy lên'], params: {} },
  { clip: 'Dance', kind: 'dance', keywords: ['múa', 'dance', 'nhảy múa', 'khiêu vũ', 'ballet', 'nhảy nhót'], params: {} },
  { clip: 'Idle', kind: 'idle', keywords: ['đứng', 'idle', 'đứng yên', 'nghỉ', 'stand', 'thở'], params: {} },
  { clip: 'Death', kind: 'lie', keywords: ['nằm', 'lie', 'nằm xuống', 'ngủ', 'sleep', 'chết', 'death', 'ngã', 'die', 'gục', 'fall'], params: { endPose: 'lying' } },
  { clip: 'Hurt', kind: 'hurt', keywords: ['đau', 'hurt', 'bị thương', 'trúng đòn', 'injured', 'giật lùi'], params: {} },
  { clip: 'Slam', kind: 'monster', keywords: ['đập', 'slam', 'nện', 'smash', 'đập đất'], params: {} },
  { clip: 'Roar', kind: 'monster', keywords: ['gầm', 'roar', 'hét', 'shout', 'gầm lên'], params: {} },
  { clip: 'TailSwipe', kind: 'monster', keywords: ['quét đuôi', 'tail', 'đuôi', 'vẫy đuôi'], params: {} },
  { clip: 'Pounce', kind: 'move', keywords: ['vồ', 'pounce', 'chồm', 'nhảy vồ'], params: {} },
]);

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

// --- FK tối giản (bản sao theo convention 13/14 — chỉ phục vụ tự kiểm) -----
const TAU = Math.PI * 2;
const D2R = Math.PI / 180;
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
      // Combo có thể có track ngắn hơn (chỉ xuất hiện ở 1 clip con):
      // frame vượt thì coi như xoay 0 (về T-pose), không crash.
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

function lerp(a, b, t) { return a + (b - a) * t; }
function smoothstep(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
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
// Dance — múa, 2.4 s, lặp. Builder procedural RIÊNG của 54 (13–17 chưa có).
// Tay vung sóng 2 nhịp + bước tại chỗ + hông lắc; chân tay đều travel > 0.
// ---------------------------------------------------------------------------
export function buildDanceClip(profile, { fps = 30 } = {}) {
  const duration = 2.4;
  const times = timesFor(duration, fps);
  const p = (t) => (TAU * t) / duration;
  const hipY0 = hipY(profile);
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [2 * Math.sin(p(t)), 6 * Math.sin(p(t)), 8 * Math.sin(2 * p(t))],
      (t) => [0.02 * Math.sin(p(t)), hipY0 + 0.02 * ((1 - Math.cos(2 * p(t))) / 2), 0],
    ),
    spine: track(times, (t) => [3 * Math.sin(p(t) + 0.4), 0, 4 * Math.sin(p(t))]),
    chest: track(times, (t) => [2 * Math.sin(p(t)), -5 * Math.sin(p(t)), 3 * Math.sin(p(t))]),
    head: track(times, (t) => [2 * Math.sin(p(t) + 0.8), 6 * Math.sin(p(t)), 4 * Math.sin(p(t))]),
    shoulder_L: track(times, (t) => [0, 30 * Math.sin(p(t)), 35 + 25 * Math.sin(2 * p(t))]),
    shoulder_R: track(times, (t) => [0, -30 * Math.sin(p(t)), -(35 + 25 * Math.sin(2 * p(t) + Math.PI))]),
    lowerArm_L: track(times, (t) => [0, 0, 12 + 8 * Math.sin(2 * p(t) + 0.5)]),
    lowerArm_R: track(times, (t) => [0, 0, -(12 + 8 * Math.sin(2 * p(t) + Math.PI + 0.5))]),
    upperLeg_L: track(times, (t) => [-18 * Math.sin(p(t)), 0, 0]),
    upperLeg_R: track(times, (t) => [-18 * Math.sin(p(t) + Math.PI), 0, 0]),
    lowerLeg_L: track(times, (t) => [12 + 12 * Math.sin(p(t) + 2.0), 0, 0]),
    lowerLeg_R: track(times, (t) => [12 + 12 * Math.sin(p(t) + Math.PI + 2.0), 0, 0]),
    foot_L: track(times, (t) => [6 * Math.sin(p(t) + 0.6), 0, 0]),
    foot_R: track(times, (t) => [6 * Math.sin(p(t) + Math.PI + 0.6), 0, 0]),
  };
  const clip = makeClip('Dance', duration, fps, tracks);
  for (const [bone, min] of Object.entries({ hand_L: 0.05, hand_R: 0.05, foot_L: 0.05, foot_R: 0.05 })) {
    const t = travelOf(clip, profile, bone);
    if (!(t > min)) throw new Error(`Dance: travel ${bone} = ${t.toFixed(3)} m < ${min} m (limb-dead?)`);
  }
  if (!(loopErrorDeg(clip) < 2)) throw new Error(`Dance: loop sai lệch ${loopErrorDeg(clip).toFixed(2)}° >= 2°`);
  return clip;
}

// ---------------------------------------------------------------------------
// Kick — đá cao chân phải, 0.9 s, 1 lần. Builder procedural RIÊNG của 54.
// Co gối 0–0.3 s -> duỗi đá về trước 0.3–0.5 s (upperLeg -55°) -> thu về.
// ---------------------------------------------------------------------------
export function buildKickClip(profile, { fps = 30 } = {}) {
  const duration = 0.9;
  const times = timesFor(duration, fps);
  const hipY0 = hipY(profile);
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [kf(t, [[0, 0], [0.3, 6], [0.5, -6], [0.9, 0]]), 0, 0],
      (t) => [0, kf(t, [[0, hipY0], [0.3, hipY0 - 0.04], [0.5, hipY0 + 0.02], [0.9, hipY0]]),
        kf(t, [[0, 0], [0.3, 0.01], [0.5, 0.08], [0.9, 0]])],
    ),
    chest: track(times, (t) => [
      kf(t, [[0, 0], [0.3, 8], [0.5, -6], [0.9, 0]]),
      kf(t, [[0, 0], [0.3, -6], [0.5, 6], [0.9, 0]]),
      0,
    ]),
    head: track(times, (t) => [0, kf(t, [[0, 0], [0.5, 5], [0.9, 0]]), 0]),
    upperLeg_R: track(times, (t) => [
      kf(t, [[0, 0], [0.3, 20], [0.5, -55], [0.7, -20], [0.9, 0]]),
      0, 0,
    ]),
    lowerLeg_R: track(times, (t) => [
      kf(t, [[0, 5], [0.3, 55], [0.5, 8], [0.7, 20], [0.9, 5]]),
      0, 0,
    ]),
    foot_R: track(times, (t) => [
      kf(t, [[0, 0], [0.3, -10], [0.5, 5], [0.9, 0]]),
      0, 0,
    ]),
    upperLeg_L: track(times, (t) => [
      kf(t, [[0, 0], [0.3, 8], [0.5, -6], [0.9, 0]]),
      0, 0,
    ]),
    lowerLeg_L: track(times, (t) => [
      kf(t, [[0, 5], [0.3, 12], [0.5, 8], [0.9, 5]]),
      0, 0,
    ]),
    shoulder_L: track(times, (t) => [
      0,
      kf(t, [[0, 0], [0.3, 12], [0.5, -18], [0.9, 0]]),
      kf(t, [[0, 0], [0.5, 25], [0.9, 0]]),
    ]),
    shoulder_R: track(times, (t) => [
      0,
      kf(t, [[0, 0], [0.3, -12], [0.5, 18], [0.9, 0]]),
      kf(t, [[0, 0], [0.5, -25], [0.9, 0]]),
    ]),
  };
  const clip = makeClip('Kick', duration, fps, tracks);
  const t = travelOf(clip, profile, 'foot_R');
  if (!(t > 0.15)) throw new Error(`Kick: travel foot_R = ${t.toFixed(3)} m < 0.15 m (limb-dead?)`);
  return clip;
}

// ---------------------------------------------------------------------------
// Nối clip end-to-end (combo). Cùng fps; times dời theo tổng duration trước.
// positions giữ nguyên từng clip (clip 13–14 bắt đầu/kết thúc ở 0 nên
// không nhảy root tại mối nối — clip nào positions không về 0 thì ghi chú).
// ---------------------------------------------------------------------------
export function sequenceClips(clips, { name = null } = {}) {
  if (!Array.isArray(clips) || clips.length === 0) {
    throw new Error('sequenceClips: cần ít nhất 1 clip.');
  }
  const fps = clips[0].fps;
  for (const c of clips) {
    if (c.fps !== fps) throw new Error(`sequenceClips: fps lệch (${c.fps} != ${fps}) — bake về cùng fps trước.`);
  }
  const tracks = {};
  let offset = 0;
  for (const c of clips) {
    for (const [bone, tr] of Object.entries(c.tracks ?? {})) {
      if (!tracks[bone]) tracks[bone] = { times: [], rotationsDeg: [], positions: null };
      const t = tracks[bone];
      let appended = 0;
      for (let i = 0; i < tr.times.length; i++) {
        // Bỏ mẫu đầu của clip sau (trùng thời điểm mối nối với mẫu cuối clip trước).
        if (offset > 0 && i === 0) continue;
        t.times.push(+(tr.times[i] + offset).toFixed(4));
        t.rotationsDeg.push([...tr.rotationsDeg[i]]);
        appended += 1;
      }
      if (tr.positions) {
        if (!t.positions) t.positions = [];
        // Nếu clip trước không có positions mà clip này có: lấp đầu bằng
        // vị trí đầu của clip này (không bịa số khác).
        while (t.positions.length < t.times.length - appended) {
          t.positions.push([...tr.positions[0]]);
        }
        for (let i = 0; i < tr.positions.length; i++) {
          if (offset > 0 && i === 0) continue;
          t.positions.push([...tr.positions[i]]);
        }
      } else if (t.positions) {
        // Clip không có positions xen giữa clip có positions: giữ vị trí cuối.
        const last = t.positions[t.positions.length - 1];
        for (let k = 0; k < appended; k++) t.positions.push([...last]);
      }
    }
    offset += c.duration;
  }
  for (const t of Object.values(tracks)) {
    if (!t.positions) delete t.positions;
    else if (t.positions.length !== t.times.length) {
      // Căn lại: track nào lệch positions thì bỏ positions (không bịa số).
      delete t.positions;
    }
  }
  const duration = +offset.toFixed(4);
  return { name: name ?? clips.map((c) => c.name).join('+'), duration, fps,
    procedural: true, tracks,
    sequence: { parts: clips.map((c) => c.name), note: 'Combo procedural: nối clip 13–17 end-to-end.' } };
}

// ---------------------------------------------------------------------------
// Phân tích prompt (không build clip)
// ---------------------------------------------------------------------------
export function analyzeTextPrompt(prompt) {
  const text = String(prompt ?? '').toLowerCase();
  const words = text.split(/[^a-zà-ỹ0-9]+/i).filter(Boolean);
  let best = null, bestScore = 0;
  const matched = [];
  for (const row of PROMPT_TABLE) {
    let score = 0;
    for (const kw of row.keywords) {
      if (text.includes(kw)) { score += kw.length; matched.push(kw); }
    }
    if (score > bestScore) { bestScore = score; best = row; }
  }
  const unmatched = words.filter((w) => !PROMPT_TABLE.some((r) => r.keywords.some((k) => k.includes(w) || w.includes(k))));
  if (!best) {
    return { clip: 'Idle', kind: 'idle', confidence: 0, matchedKeywords: [],
      unmatchedKeywords: unmatched, params: {}, procedural: true, source: SOURCE,
      note: 'Không khớp từ khoá nào — mặc định Idle procedural.' };
  }
  const confidence = clamp(bestScore / Math.max(4, text.length * 0.5), 0.05, 0.95);
  return { clip: best.clip, kind: best.kind, confidence: +confidence.toFixed(2),
    matchedKeywords: [...new Set(matched)], unmatchedKeywords: unmatched,
    params: { ...best.params }, procedural: true, source: SOURCE,
    note: 'Chọn clip PROCEDURAL theo từ khoá — không phải model AI.' };
}

// Combo võ: múa quyền = Attack + Thrust + Slash nối nhau.
const COMBO_KEYWORDS = ['múa quyền', 'quyền', 'combo', 'liên hoàn', 'võ thuật', 'martial arts'];
function isComboPrompt(text) {
  return COMBO_KEYWORDS.some((k) => text.includes(k));
}

// Chọn builder phù hợp profile kind (vd 'chạy' + quadruped -> Gallop,
// 'đi' + chibi -> Waddle, 'gầm' chỉ monster). Trả {clip, builder} hoặc null.
export function resolveClipForProfile(prompt, profile) {
  const choice = analyzeTextPrompt(prompt);
  const kind = profile?.kind ?? 'human';
  const text = String(prompt ?? '').toLowerCase();
  if (isComboPrompt(text) && (kind === 'human' || kind === 'nonhuman')) {
    return { ...choice, clip: 'MartialArtsCombo', kind: 'martial-arts', combo: ['Attack', 'Thrust', 'Slash'] };
  }
  const entry = CLIP_BUILDERS[choice.clip];
  if (entry && entry.profiles.includes(kind)) return { ...choice, combo: null };
  // Fallback cùng nhóm: tìm clip cùng kind dùng được cho profile này.
  const sameKind = PROMPT_TABLE.filter((r) => r.kind === choice.kind
    && CLIP_BUILDERS[r.clip]?.profiles.includes(kind));
  if (sameKind.length) {
    const alt = sameKind[0];
    return { ...choice, clip: alt.clip, params: { ...alt.params }, combo: null,
      fallbackFrom: choice.clip, note: `${choice.clip} không có cho kind=${kind} — dùng ${alt.clip} thay thế (procedural).` };
  }
  return { ...choice, clip: null, combo: null, available: false,
    reason: `Không có clip procedural cho prompt này trên profile kind=${kind}.` };
}

function measureClip(clip, profile) {
  const v = validateClip(clip, profile);
  const names = new Set(['hand_L', 'hand_R', 'foot_L', 'foot_R', 'hips']);
  for (const ch of Object.values(profile.ikChains ?? {})) {
    if (typeof ch?.effector === 'string') names.add(ch.effector);
  }
  const travel = {};
  for (const bone of names) {
    if (!(profile.bones ?? []).some((b) => b.name === bone)) continue;
    travel[bone] = +travelOf(clip, profile, bone).toFixed(4);
  }
  travel.maxM = +Math.max(0, ...Object.values(travel)).toFixed(4);
  return { validation: v, travel };
}

// textToClip(prompt, profile, {fps}) => {prompt, choice, clip, validation,
//   travel, built} — build clip thật + đo travel + validate.
// Combo 'múa quyền' trả clip nối Attack+Thrust+Slash.
export function textToClip(prompt, profile, { fps = 30 } = {}) {
  if (!profile || !Array.isArray(profile.bones)) {
    throw new Error('textToClip: cần profile có bones[].');
  }
  const resolved = resolveClipForProfile(prompt, profile);
  if (!resolved.clip) {
    return { prompt, choice: resolved, clip: null, built: false,
      reason: resolved.reason ?? 'Không resolve được clip.' };
  }
  let clip;
  if (resolved.combo) {
    const parts = resolved.combo.map((name) => CLIP_BUILDERS[name].fn(profile, { fps }));
    clip = sequenceClips(parts, { name: 'MartialArtsCombo' });
  } else {
    clip = CLIP_BUILDERS[resolved.clip].fn(profile, { fps });
  }
  const { validation, travel } = measureClip(clip, profile);
  return { prompt, choice: resolved, clip, built: true,
    validation, travel,
    note: 'Clip PROCEDURAL (module 13–17 + builder 54 Dance/Kick) — không phải model AI.' };
}

export function listPromptClips() {
  return Object.keys(CLIP_BUILDERS);
}

// 16 prompt mẫu đo được: mỗi prompt build ra clip có travel > 0 và
// validateClip PASS trên profile tương ứng (kiểm trong test-53-55-c).
export const SAMPLE_PROMPTS = Object.freeze([
  { prompt: 'võ sư múa quyền', profile: 'human', expectClip: 'MartialArtsCombo' },
  { prompt: 'đánh kiếm', profile: 'human', expectClip: 'Slash' },
  { prompt: 'đâm kiếm', profile: 'human', expectClip: 'Thrust' },
  { prompt: 'chém ngang bằng kiếm', profile: 'human', expectClip: 'Slash' },
  { prompt: 'chạy nhanh', profile: 'human', expectClip: 'Run' },
  { prompt: 'đi bộ', profile: 'human', expectClip: 'Walk' },
  { prompt: 'nhảy lên cao', profile: 'human', expectClip: 'Jump' },
  { prompt: 'nằm xuống ngủ', profile: 'human', expectClip: 'Death' },
  { prompt: 'múa', profile: 'human', expectClip: 'Dance' },
  { prompt: 'đấm thẳng', profile: 'human', expectClip: 'Attack' },
  { prompt: 'đá cao', profile: 'human', expectClip: 'Kick' },
  { prompt: 'đứng yên thở', profile: 'human', expectClip: 'Idle' },
  { prompt: 'quái vật gầm lên', profile: 'monster', expectClip: 'Roar' },
  { prompt: 'ngựa phi nước đại', profile: 'quadruped', expectClip: 'Gallop' },
  { prompt: 'chibi đi lạch bạch', profile: 'chibi', expectClip: 'Waddle' },
  { prompt: 'ngã xuống chết', profile: 'human', expectClip: 'Death' },
]);
