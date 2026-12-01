// test-13-18.mjs — Kiểm nhanh nhóm C (file 13–18), RIGA 2.0.
// Chạy: node test-13-18.mjs  (trong ~/workspace/blendernew-rig-v2/js/riga2/)
// Profile giả TỐI THIỂU tự định nghĩa tại đây theo CONTRACT (không import
// file profile của nhóm khác). FK trong file test này viết độc lập (cùng quy
// ước Euler XYZ R = Rx*Ry*Rz) để đối chiếu với travelOf nội bộ từng file.
// Kiểm: build được, times đúng số mẫu, số hữu hạn, clip lặp sai lệch < 2°,
// travel cổ tay/bàn chân theo ngưỡng, secondary không mất peak > 10%.
// Exit 1 nếu có FAIL. In thêm số dòng + byte từng file.
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { CLIPS as CLIPS13, listClips as list13 } from './13-clip-idle-walk-run.js';
import { CLIPS as CLIPS14, listClips as list14 } from './14-clip-attack.js';
import { CLIPS as CLIPS15, listClips as list15 } from './15-clip-monster.js';
import { CLIPS as CLIPS16, listClips as list16 } from './16-clip-quadruped.js';
import { CLIPS as CLIPS17, listClips as list17 } from './17-clip-nonhuman.js';
import {
  catmullRomSmooth, catmullRomPoint, bakeClip, addSecondaryMotion, smoothClip,
} from './18-smoothing-secondary.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const D2R = Math.PI / 180;

// ---------------------------------------------------------------------------
// Profile giả tối thiểu theo CONTRACT
// ---------------------------------------------------------------------------
function bone(name, parent, pos, lengthM = 0.1, side = 'C') {
  return { name, parent, pos, rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM, side };
}

function humanBones(hipYv, s) {
  // s: scale tay/chân (1 = người 1.8 m, nhỏ hơn = chibi)
  const B = [];
  B.push(bone('hips', null, [0, hipYv, 0], 0.15));
  B.push(bone('spine', 'hips', [0, 0.10 * s, 0], 0.18));
  B.push(bone('chest', 'spine', [0, 0.15 * s, 0], 0.20));
  B.push(bone('neck', 'chest', [0, 0.20 * s, 0], 0.08));
  B.push(bone('head', 'neck', [0, 0.08 * s, 0], 0.13));
  B.push(bone('jaw', 'head', [0, -0.05, 0.06], 0.05));
  B.push(bone('ear_L', 'head', [0.07, 0.06, 0], 0.05, 'L'));
  B.push(bone('ear_R', 'head', [-0.07, 0.06, 0], 0.05, 'R'));
  B.push(bone('horn_L', 'head', [0.05, 0.12, 0], 0.08, 'L'));
  B.push(bone('horn_R', 'head', [-0.05, 0.12, 0], 0.08, 'R'));
  for (const sd of ['L', 'R']) {
    const x = sd === 'L' ? 1 : -1;
    B.push(bone(`shoulder_${sd}`, 'chest', [0.20 * x, 0.16 * s, 0], 0.05, sd));
    B.push(bone(`upperArm_${sd}`, `shoulder_${sd}`, [0.02 * x, 0, 0], 0.30 * s, sd));
    B.push(bone(`lowerArm_${sd}`, `upperArm_${sd}`, [0.30 * s * x, 0, 0], 0.28 * s, sd));
    B.push(bone(`hand_${sd}`, `lowerArm_${sd}`, [0.28 * s * x, 0, 0], 0.10, sd));
    B.push(bone(`upperLeg_${sd}`, 'hips', [0.10 * x, -0.02, 0], 0.45 * s, sd));
    B.push(bone(`lowerLeg_${sd}`, `upperLeg_${sd}`, [0, -0.45 * s, 0], 0.42 * s, sd));
    B.push(bone(`foot_${sd}`, `lowerLeg_${sd}`, [0, -0.42 * s, 0], 0.12, sd));
    B.push(bone(`toe_${sd}`, `foot_${sd}`, [0, -0.02, 0.10], 0.08, sd));
  }
  for (let i = 1; i <= 5; i++) {
    B.push(bone(`tail_${i}`, i === 1 ? 'hips' : `tail_${i - 1}`,
      i === 1 ? [0, 0.05, -0.08] : [0, 0, -0.15], 0.15));
  }
  B.push(bone('wing_L', 'chest', [0.15, 0.15, -0.10], 0.30, 'L'));
  B.push(bone('wing_R', 'chest', [-0.15, 0.15, -0.10], 0.30, 'R'));
  return B;
}

const PROFILE_HUMAN = {
  id: 'human', kind: 'human', label: 'Human', heightM: 1.8, legCount: 2, armCount: 2,
  bones: humanBones(0.95, 1),
  hinge: { elbow: { axis: 'z', minDeg: 0, maxDeg: 145 }, knee: { axis: 'x', minDeg: 0, maxDeg: 135 },
    wrist: { axis: 'x', minDeg: -70, maxDeg: 70 }, ankle: { axis: 'x', minDeg: -45, maxDeg: 45 } },
  proportions: { headRatio: 0.13, armRatio: 0.44, legRatio: 0.53, torsoRatio: 0.30 },
  ikChains: {},
  clips: ['Idle', 'Walk', 'Run', 'Attack', 'Jump', 'Hurt', 'Death'],
};

const PROFILE_MONSTER4 = {
  id: 'monster4', kind: 'monster', label: 'Monster 4 arms', heightM: 2.2, legCount: 2, armCount: 4,
  bones: [
    ...humanBones(1.15, 1.2),
    bone('shoulder_L2', 'chest', [0.20, 0.05, 0], 0.05, 'L'),
    bone('upperArm_L2', 'shoulder_L2', [0.02, 0, 0], 0.28, 'L'),
    bone('lowerArm_L2', 'upperArm_L2', [0.28, 0, 0], 0.26, 'L'),
    bone('hand_L2', 'lowerArm_L2', [0.26, 0, 0], 0.10, 'L'),
    bone('shoulder_R2', 'chest', [-0.20, 0.05, 0], 0.05, 'R'),
    bone('upperArm_R2', 'shoulder_R2', [-0.02, 0, 0], 0.28, 'R'),
    bone('lowerArm_R2', 'upperArm_R2', [-0.28, 0, 0], 0.26, 'R'),
    bone('hand_R2', 'lowerArm_R2', [-0.26, 0, 0], 0.10, 'R'),
  ],
  hinge: PROFILE_HUMAN.hinge,
  proportions: { headRatio: 0.11, armRatio: 0.5, legRatio: 0.55, torsoRatio: 0.32 },
  ikChains: {},
  clips: ['Slam', 'Roar', 'TailSwipe'],
};

function quadLeg(suffix, x, z) {
  return [
    bone(`upperLeg_${suffix}`, 'hips', [x, -0.04, z], 0.32),
    bone(`lowerLeg_${suffix}`, `upperLeg_${suffix}`, [0, -0.32, 0], 0.30),
    bone(`foot_${suffix}`, `lowerLeg_${suffix}`, [0, -0.30, 0], 0.12),
  ];
}
const PROFILE_QUAD = {
  id: 'quad', kind: 'quadruped', label: 'Quadruped', heightM: 1.1, legCount: 4, armCount: 0,
  bones: [
    bone('hips', null, [0, 0.75, 0], 0.15),
    bone('spine', 'hips', [0, 0.05, 0.18], 0.18),
    bone('chest', 'spine', [0, 0.05, 0.22], 0.20),
    bone('neck', 'chest', [0, 0.08, 0.22], 0.08),
    bone('head', 'neck', [0, 0.06, 0.18], 0.13),
    bone('jaw', 'head', [0, -0.04, 0.05], 0.05),
    bone('tail_1', 'hips', [0, 0.05, -0.20], 0.18),
    bone('tail_2', 'tail_1', [0, 0, -0.18], 0.18),
    bone('tail_3', 'tail_2', [0, 0, -0.18], 0.18),
    ...quadLeg('FL', 0.12, 0.30), ...quadLeg('FR', -0.12, 0.30),
    ...quadLeg('BL', 0.12, -0.30), ...quadLeg('BR', -0.12, -0.30),
  ],
  hinge: PROFILE_HUMAN.hinge,
  proportions: { headRatio: 0.12, armRatio: 0, legRatio: 0.40, torsoRatio: 0.45 },
  ikChains: {},
  clips: ['Gallop', 'Pounce', 'WalkQuadruped'],
};

const PROFILE_CHIBI = {
  id: 'chibi', kind: 'nonhuman', label: 'Chibi', heightM: 1.0, legCount: 2, armCount: 2,
  bones: humanBones(0.55, 0.55),
  hinge: PROFILE_HUMAN.hinge,
  proportions: { headRatio: 0.25, armRatio: 0.32, legRatio: 0.46, torsoRatio: 0.30 },
  ikChains: {},
  clips: ['Waddle', 'ReptileSlither'],
};

function spiderLeg(n, x, z) {
  return [
    bone(`upperLeg_${n}`, 'hips', [x, -0.02, z], 0.16),
    bone(`lowerLeg_${n}`, `upperLeg_${n}`, [0, -0.16, 0], 0.14),
    bone(`foot_${n}`, `lowerLeg_${n}`, [0, -0.14, 0], 0.08),
  ];
}
const PROFILE_SPIDER = {
  id: 'spider', kind: 'nonhuman', label: 'Spider', heightM: 0.5, legCount: 6, armCount: 0,
  bones: [
    bone('hips', null, [0, 0.32, 0], 0.12),
    bone('spine', 'hips', [0, 0.03, 0.12], 0.12),
    bone('chest', 'spine', [0, 0.03, 0.12], 0.12),
    bone('head', 'chest', [0, 0.04, 0.12], 0.08),
    ...spiderLeg(1, 0.16, 0.22), ...spiderLeg(2, -0.16, 0.22),
    ...spiderLeg(3, 0.16, 0.0), ...spiderLeg(4, -0.16, 0.0),
    ...spiderLeg(5, 0.16, -0.22), ...spiderLeg(6, -0.16, -0.22),
  ],
  hinge: PROFILE_HUMAN.hinge,
  proportions: { headRatio: 0.15, armRatio: 0, legRatio: 0.35, torsoRatio: 0.4 },
  ikChains: {},
  clips: ['SpiderWalk'],
};

// ---------------------------------------------------------------------------
// FK độc lập cho test (cùng quy ước như file clip)
// ---------------------------------------------------------------------------
function matMul(A, B) {
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) C[i][j] += A[i][k] * B[k][j];
  return C;
}
function matVec(M, v) {
  return [M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
    M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
    M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2]];
}
function eulerMat([rx, ry, rz]) {
  const cx = Math.cos(rx * D2R), sx = Math.sin(rx * D2R);
  const cy = Math.cos(ry * D2R), sy = Math.sin(ry * D2R);
  const cz = Math.cos(rz * D2R), sz = Math.sin(rz * D2R);
  return matMul(matMul(
    [[1, 0, 0], [0, cx, -sx], [0, sx, cx]],
    [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]),
    [[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]);
}
function fkTravel(clip, profile, boneName) {
  const byName = new Map(profile.bones.map((b) => [b.name, b]));
  const depth = new Map();
  const getD = (b) => {
    if (depth.has(b.name)) return depth.get(b.name);
    depth.set(b.name, 0);
    const d = (!b.parent || !byName.has(b.parent)) ? 0 : getD(byName.get(b.parent)) + 1;
    depth.set(b.name, d); return d;
  };
  const bones = [...profile.bones].sort((a, b) => getD(a) - getD(b));
  const n = Object.values(clip.tracks)[0].times.length;
  const pos = [];
  for (let i = 0; i < n; i++) {
    const world = new Map();
    for (const b of bones) {
      const tr = clip.tracks[b.name];
      const R = eulerMat(tr ? tr.rotationsDeg[i] : [0, 0, 0]);
      if (!b.parent || !world.has(b.parent)) {
        let p = [...b.pos];
        if (b.name === 'hips' && tr && tr.positions) p = [...tr.positions[i]];
        world.set(b.name, { pos: p, R });
      } else {
        const par = world.get(b.parent);
        const off = matVec(par.R, b.pos);
        world.set(b.name, { pos: [par.pos[0] + off[0], par.pos[1] + off[1], par.pos[2] + off[2]], R: matMul(par.R, R) });
      }
    }
    const w = world.get(boneName);
    if (w) pos.push(w.pos);
  }
  if (pos.length < 2) return 0;
  let max = 0;
  for (const p of pos) max = Math.max(max, Math.hypot(p[0] - pos[0][0], p[1] - pos[0][1], p[2] - pos[0][2]));
  return max;
}
function trackRange(clip, boneName, idx) {
  const tr = clip.tracks[boneName];
  if (!tr) return 0;
  let mn = Infinity, mx = -Infinity;
  for (const r of tr.rotationsDeg) { mn = Math.min(mn, r[idx]); mx = Math.max(mx, r[idx]); }
  return mx - mn;
}
function trackPeak(clip, boneName) {
  const tr = clip.tracks[boneName];
  if (!tr) return 0;
  let m = 0;
  for (const r of tr.rotationsDeg) for (const v of r) m = Math.max(m, Math.abs(v));
  return m;
}
function loopError(clip) {
  let max = 0;
  for (const tr of Object.values(clip.tracks)) {
    const a = tr.rotationsDeg[0], b = tr.rotationsDeg[tr.rotationsDeg.length - 1];
    for (let k = 0; k < 3; k++) max = Math.max(max, Math.abs(b[k] - a[k]));
  }
  return max;
}

// ---------------------------------------------------------------------------
// Khung kiểm
// ---------------------------------------------------------------------------
let pass = 0, fail = 0;
const failures = [];
function check(name, cond, detail = '') {
  if (cond) { pass++; }
  else { fail++; failures.push(`${name} :: ${detail}`); console.log(`FAIL: ${name} :: ${detail}`); }
}

function checkClipGeneric(clip, profile, { fps = 30, loop = false } = {}) {
  const tag = clip.name;
  check(`${tag}: procedural=true`, clip.procedural === true);
  check(`${tag}: duration>0`, clip.duration > 0, `duration=${clip.duration}`);
  check(`${tag}: fps=${fps}`, clip.fps === fps, `fps=${clip.fps}`);
  for (const [bn, tr] of Object.entries(clip.tracks)) {
    const expect = Math.round(clip.duration * fps) + 1;
    check(`${tag}/${bn}: đủ ${expect} mẫu`, tr.times.length === expect, `có ${tr.times.length}`);
    check(`${tag}/${bn}: times[0]=0`, tr.times[0] === 0, `times[0]=${tr.times[0]}`);
    check(`${tag}/${bn}: times cuối=duration`, Math.abs(tr.times[tr.times.length - 1] - clip.duration) < 1e-9,
      `cuối=${tr.times[tr.times.length - 1]}`);
    let inc = true, fin = true;
    for (let i = 1; i < tr.times.length; i++) if (!(tr.times[i] > tr.times[i - 1])) inc = false;
    for (const r of tr.rotationsDeg) for (const v of r) if (!Number.isFinite(v)) fin = false;
    if (tr.positions) for (const p of tr.positions) for (const v of p) if (!Number.isFinite(v)) fin = false;
    check(`${tag}/${bn}: times tăng dần`, inc);
    check(`${tag}/${bn}: số hữu hạn`, fin);
    check(`${tag}/${bn}: rotations khớp times`, tr.rotationsDeg.length === tr.times.length);
    if (tr.positions) check(`${tag}/${bn}: positions khớp times`, tr.positions.length === tr.times.length);
  }
  if (loop) {
    const e = loopError(clip);
    check(`${tag}: loop sai lệch <2°`, e < 2, `sai lệch=${e.toFixed(4)}°`);
  }
  return tag;
}

function travelCheck(clip, profile, bone, min, label) {
  const t = fkTravel(clip, profile, bone);
  check(`${clip.name}: travel ${label || bone} > ${min} m`, t > min, `travel=${t.toFixed(3)} m`);
  return t;
}

// ---------------------------------------------------------------------------
// 13 — Idle / Walk / Run (human + chibi để kiểm tỉ lệ)
// ---------------------------------------------------------------------------
console.log('--- 13 idle/walk/run ---');
check('13 listClips', JSON.stringify(list13()) === JSON.stringify(['Idle', 'Walk', 'Run']), list13().join(','));
for (const [name, fn] of Object.entries(CLIPS13)) {
  const clip = fn(PROFILE_HUMAN, { fps: 30 });
  checkClipGeneric(clip, PROFILE_HUMAN, { loop: true });
  travelCheck(clip, PROFILE_HUMAN, 'hand_L', 0.05);
  travelCheck(clip, PROFILE_HUMAN, 'hand_R', 0.05);
  travelCheck(clip, PROFILE_HUMAN, 'foot_L', 0.05);
  travelCheck(clip, PROFILE_HUMAN, 'foot_R', 0.05);
}
// Walk/Run trên chibi (chân ngắn hơn vẫn phải cử động thật)
for (const fn of [CLIPS13.Walk, CLIPS13.Run]) {
  const clip = fn(PROFILE_CHIBI, { fps: 30 });
  checkClipGeneric(clip, PROFILE_CHIBI, { loop: true });
  travelCheck(clip, PROFILE_CHIBI, 'foot_L', 0.05);
  travelCheck(clip, PROFILE_CHIBI, 'hand_L', 0.05);
}

// ---------------------------------------------------------------------------
// 14 — Attack / Thrust / Slash / Jump / Hurt / Death
// ---------------------------------------------------------------------------
console.log('--- 14 attack ---');
check('14 listClips', JSON.stringify(list14()) === JSON.stringify(['Attack', 'Thrust', 'Slash', 'Jump', 'Hurt', 'Death']), list14().join(','));
for (const [name, fn] of Object.entries(CLIPS14)) {
  const clip = fn(PROFILE_HUMAN, { fps: 30 });
  checkClipGeneric(clip, PROFILE_HUMAN, { loop: false });
}
for (const n of ['Attack', 'Thrust', 'Slash']) {
  travelCheck(CLIPS14[n](PROFILE_HUMAN, { fps: 30 }), PROFILE_HUMAN, 'hand_R', 0.15, `${n} hand_R`);
}
{
  const jump = CLIPS14.Jump(PROFILE_HUMAN, { fps: 30 });
  const ys = jump.tracks.hips.positions.map((p) => p[1]);
  const peak = Math.max(...ys) - 0.95;
  check('Jump: hips nhấc > 0.3 m', peak > 0.3, `peak=+${peak.toFixed(3)} m`);
  check('Jump: kết thúc đúng hips.y gốc', Math.abs(ys[ys.length - 1] - 0.95) < 1e-9, `cuối=${ys[ys.length - 1]}`);
}
{
  const hurt = CLIPS14.Hurt(PROFILE_HUMAN, { fps: 30 });
  const zs = hurt.tracks.hips.positions.map((p) => p[2]);
  check('Hurt: hips lùi > 0.05 m', Math.min(...zs) < -0.05, `min z=${Math.min(...zs).toFixed(3)} m`);
}
{
  const death = CLIPS14.Death(PROFILE_HUMAN, { fps: 30 });
  const rx = death.tracks.hips.rotationsDeg;
  check('Death: ngã ngửa rx cuối <= -60°', rx[rx.length - 1][0] <= -60, `cuối=${rx[rx.length - 1][0]}°`);
  const ys = death.tracks.hips.positions.map((p) => p[1]);
  check('Death: hips hạ < 0.3 m', ys[ys.length - 1] < 0.3, `cuối y=${ys[ys.length - 1]}`);
  let still = true;
  const n = rx.length;
  for (let i = Math.floor(n * 2 / 3); i < n; i++) {
    if (Math.abs(rx[i][0] - rx[n - 1][0]) > 1e-9) still = false;
  }
  check('Death: 0.5 s cuối đứng yên', still);
}

// ---------------------------------------------------------------------------
// 15 — Slam / Roar / TailSwipe (monster 4 tay + human 2 tay)
// ---------------------------------------------------------------------------
console.log('--- 15 monster ---');
check('15 listClips', JSON.stringify(list15()) === JSON.stringify(['Slam', 'Roar', 'TailSwipe']), list15().join(','));
for (const [name, fn] of Object.entries(CLIPS15)) {
  const clip = fn(PROFILE_MONSTER4, { fps: 30 });
  checkClipGeneric(clip, PROFILE_MONSTER4, { loop: false });
}
travelCheck(CLIPS15.Slam(PROFILE_MONSTER4, { fps: 30 }), PROFILE_MONSTER4, 'hand_L', 0.15, 'Slam hand_L');
travelCheck(CLIPS15.Slam(PROFILE_MONSTER4, { fps: 30 }), PROFILE_MONSTER4, 'hand_L2', 0.15, 'Slam hand_L2 (tay phụ)');
travelCheck(CLIPS15.Roar(PROFILE_MONSTER4, { fps: 30 }), PROFILE_MONSTER4, 'hand_L', 0.1, 'Roar hand_L');
{
  const roar = CLIPS15.Roar(PROFILE_MONSTER4, { fps: 30 });
  check('Roar: jaw mở > 15°', trackRange(roar, 'jaw', 0) > 15, `jaw range=${trackRange(roar, 'jaw', 0).toFixed(1)}°`);
  check('Roar: đầu ngửa (head rx âm)', Math.min(...roar.tracks.head.rotationsDeg.map((r) => r[0])) < -10);
}
{
  // Tay phụ lệch pha tay chính: ở giữa nhịp giơ (t≈0.2 s) tay chính đã giơ
  // cao trong khi tay phụ còn thấp.
  const slam = CLIPS15.Slam(PROFILE_MONSTER4, { fps: 30 });
  const i = 6; // t = 0.2 s
  const mainRz = Math.abs(slam.tracks.shoulder_L.rotationsDeg[i][2]);
  const subRz = Math.abs(slam.tracks.shoulder_L2.rotationsDeg[i][2]);
  check('Slam: tay phụ lệch pha tay chính (t=0.2 s)', mainRz - subRz > 20,
    `chính=${mainRz.toFixed(1)}° phụ=${subRz.toFixed(1)}°`);
}
{
  const ts = CLIPS15.TailSwipe(PROFILE_MONSTER4, { fps: 30 });
  check('TailSwipe: tail_4 quét > 20°', trackRange(ts, 'tail_4', 1) > 20, `range=${trackRange(ts, 'tail_4', 1).toFixed(1)}°`);
  // Trễ pha dần: tail_4 đạt cực đại muộn hơn tail_1.
  const argmax = (tr, idx) => tr.rotationsDeg.reduce((bi, r, i, a) => (Math.abs(r[idx]) > Math.abs(a[bi][idx]) ? i : bi), 0);
  const i1 = argmax(ts.tracks.tail_1, 1), i4 = argmax(ts.tracks.tail_4, 1);
  check('TailSwipe: ngọn đuôi trễ pha gốc đuôi', i4 > i1, `tail_1 max @${i1}, tail_4 max @${i4}`);
  travelCheck(ts, PROFILE_MONSTER4, 'tail_4', 0.1, 'TailSwipe tail_4');
}
// Monster 2 tay (human) vẫn build được Slam/Roar
for (const n of ['Slam', 'Roar', 'TailSwipe']) {
  const clip = CLIPS15[n](PROFILE_HUMAN, { fps: 30 });
  checkClipGeneric(clip, PROFILE_HUMAN, { loop: false });
}

// ---------------------------------------------------------------------------
// 16 — Gallop / Pounce / WalkQuadruped
// ---------------------------------------------------------------------------
console.log('--- 16 quadruped ---');
check('16 listClips', JSON.stringify(list16()) === JSON.stringify(['Gallop', 'Pounce', 'WalkQuadruped']), list16().join(','));
for (const [name, fn] of Object.entries(CLIPS16)) {
  const clip = fn(PROFILE_QUAD, { fps: 30 });
  checkClipGeneric(clip, PROFILE_QUAD, { loop: name !== 'Pounce' });
}
for (const n of ['Gallop', 'WalkQuadruped']) {
  const clip = CLIPS16[n](PROFILE_QUAD, { fps: 30 });
  for (const f of ['foot_FL', 'foot_FR', 'foot_BL', 'foot_BR']) travelCheck(clip, PROFILE_QUAD, f, 0.05, `${n} ${f}`);
}
{
  const g = CLIPS16.Gallop(PROFILE_QUAD, { fps: 30 });
  const ys = g.tracks.hips.positions.map((p) => p[1]);
  check('Gallop: có pha bay (hips nhấc > 0.02 m)', Math.max(...ys) - 0.75 > 0.02, `nhấc=${(Math.max(...ys) - 0.75).toFixed(3)} m`);
  // Chân trước/sau lệch pha: FL và BL không cùng pha
  const fl = g.tracks.upperLeg_FL.rotationsDeg.map((r) => r[0]);
  const bl = g.tracks.upperLeg_BL.rotationsDeg.map((r) => r[0]);
  let same = 0; for (let i = 0; i < fl.length; i++) if (Math.abs(fl[i] - bl[i]) < 1) same++;
  check('Gallop: chân trước/sau lệch pha', same < fl.length * 0.5, `trùng pha ${same}/${fl.length} mẫu`);
}
{
  const p = CLIPS16.Pounce(PROFILE_QUAD, { fps: 30 });
  const ys = p.tracks.hips.positions.map((v) => v[1]);
  check('Pounce: hips vồ lên > 0.25 m', Math.max(...ys) - 0.75 > 0.25, `peak=+${(Math.max(...ys) - 0.75).toFixed(3)} m`);
  check('Pounce: kết thúc đúng hips.y gốc', Math.abs(ys[ys.length - 1] - 0.75) < 1e-9);
}

// ---------------------------------------------------------------------------
// 17 — Waddle / ReptileSlither / SpiderWalk
// ---------------------------------------------------------------------------
console.log('--- 17 nonhuman ---');
check('17 listClips', JSON.stringify(list17()) === JSON.stringify(['Waddle', 'ReptileSlither', 'SpiderWalk']), list17().join(','));
{
  const w = CLIPS17.Waddle(PROFILE_CHIBI, { fps: 30 });
  checkClipGeneric(w, PROFILE_CHIBI, { loop: true });
  travelCheck(w, PROFILE_CHIBI, 'hand_L', 0.05, 'Waddle hand_L');
  travelCheck(w, PROFILE_CHIBI, 'foot_L', 0.05, 'Waddle foot_L');
  check('Waddle: hông lắc rz > 5°', trackRange(w, 'hips', 2) > 5, `range=${trackRange(w, 'hips', 2).toFixed(1)}°`);
}
{
  const r = CLIPS17.ReptileSlither(PROFILE_HUMAN, { fps: 30 });
  checkClipGeneric(r, PROFILE_HUMAN, { loop: true });
  check('ReptileSlither: tail_5 uốn > 15°', trackRange(r, 'tail_5', 1) > 15, `range=${trackRange(r, 'tail_5', 1).toFixed(1)}°`);
  travelCheck(r, PROFILE_HUMAN, 'tail_5', 0.1, 'ReptileSlither tail_5');
}
{
  const s = CLIPS17.SpiderWalk(PROFILE_SPIDER, { fps: 30 });
  checkClipGeneric(s, PROFILE_SPIDER, { loop: true });
  for (let n = 1; n <= 6; n++) travelCheck(s, PROFILE_SPIDER, `foot_${n}`, 0.03, `SpiderWalk foot_${n}`);
  // Tripod: chân 1 và 2 ngược pha (tương quan âm)
  const l1 = s.tracks.upperLeg_1.rotationsDeg.map((r) => r[0]);
  const l2 = s.tracks.upperLeg_2.rotationsDeg.map((r) => r[0]);
  let corr = 0; for (let i = 0; i < l1.length; i++) corr += l1[i] * l2[i];
  check('SpiderWalk: tripod 2 nhóm ngược pha', corr < 0, `tích vô hướng=${corr.toFixed(0)}`);
  const l3 = s.tracks.upperLeg_3.rotationsDeg.map((r) => r[0]);
  let corr13 = 0; for (let i = 0; i < l1.length; i++) corr13 += l1[i] * l3[i];
  check('SpiderWalk: chân 1 và 3 cùng nhóm (cùng pha)', corr13 > 0, `tích vô hướng=${corr13.toFixed(0)}`);
}

// ---------------------------------------------------------------------------
// 18 — smoothing + secondary
// ---------------------------------------------------------------------------
console.log('--- 18 smoothing/secondary ---');
{
  // catmullRomPoint: tại t=0/1 trả đúng P1/P2
  check('CR point t=0 = P1', Math.abs(catmullRomPoint(0, 10, 20, 30, 0) - 10) < 1e-9);
  check('CR point t=1 = P2', Math.abs(catmullRomPoint(0, 10, 20, 30, 1) - 20) < 1e-9);
  // Giữ điểm đầu/cuối
  const vals = [0, 1, 0, 1, 0, 1, 0];
  const times = vals.map((_, i) => i / 6);
  const sm = catmullRomSmooth(vals, times, { strength: 1 });
  check('CR smooth giữ điểm đầu', sm[0] === vals[0]);
  check('CR smooth giữ điểm cuối', sm[sm.length - 1] === vals[vals.length - 1]);
  check('CR smooth trả cùng độ dài', sm.length === vals.length);
  // Làm mượt thật: tín hiệu nhiễu giảm độ gồ ghề (tổng |hiệu 2 lần| giảm)
  const noisy = [];
  for (let i = 0; i <= 40; i++) noisy.push(Math.sin(i * 0.3) + (i % 2 === 0 ? 0.25 : -0.25));
  const nTimes = noisy.map((_, i) => i / 40);
  const rough = (a) => a.slice(2).reduce((s, v, i) => s + Math.abs(v - 2 * a[i + 1] + a[i]), 0);
  const smN = catmullRomSmooth(noisy, nTimes, { strength: 1 });
  check('CR smooth giảm độ gồ ghề', rough(smN) < rough(noisy), `trước=${rough(noisy).toFixed(2)} sau=${rough(smN).toFixed(2)}`);
  // Vec: giữ dạng [x,y,z]
  const vecs = [[0, 0, 0], [1, 2, 0], [0, 0, 0], [1, 2, 0], [0, 0, 0]];
  const smV = catmullRomSmooth(vecs, vecs.map((_, i) => i / 4));
  check('CR smooth vec giữ dạng', Array.isArray(smV[2]) && smV[2].length === 3);
  check('CR smooth vec giữ đầu/cuối', smV[0][0] === 0 && smV[4][0] === 0);
  // strength 0 = không đổi
  const id = catmullRomSmooth(vals, times, { strength: 0 });
  check('CR smooth strength 0 giữ nguyên', JSON.stringify(id) === JSON.stringify(vals));
}
{
  // bakeClip: Walk 30 -> 60 fps
  const walk = CLIPS13.Walk(PROFILE_HUMAN, { fps: 30 });
  const baked = bakeClip(walk, 60);
  check('bakeClip: 60 fps đủ 73 mẫu', baked.tracks.hips.times.length === 73, `có ${baked.tracks.hips.times.length}`);
  check('bakeClip: giữ tên/duration/procedural', baked.name === 'Walk' && baked.duration === 1.2 && baked.procedural === true);
  check('bakeClip: loop vẫn < 2°', loopError(baked) < 2, `sai lệch=${loopError(baked).toFixed(4)}°`);
  check('bakeClip: số hữu hạn', Object.values(baked.tracks).every((tr) =>
    tr.rotationsDeg.flat().every(Number.isFinite)));
  // bakeClip 30 -> 15 fps
  const baked15 = bakeClip(walk, 15);
  check('bakeClip: 15 fps đủ 19 mẫu', baked15.tracks.hips.times.length === 19);
}
{
  // addSecondaryMotion trên Walk: thêm đuôi/tai, không mutate gốc
  const walk = CLIPS13.Walk(PROFILE_HUMAN, { fps: 30 });
  const before = JSON.stringify(walk.tracks.hips);
  const sec = addSecondaryMotion(walk, PROFILE_HUMAN, { tailLag: 0.12, earLag: 0.08, hornLag: 0.05 });
  check('secondary: không mutate clip gốc', JSON.stringify(walk.tracks.hips) === before);
  check('secondary: tạo track tail_1', !!sec.tracks.tail_1);
  check('secondary: đuôi dao động thật', trackRange(sec, 'tail_1', 1) > 2, `range=${trackRange(sec, 'tail_1', 1).toFixed(1)}°`);
  check('secondary: ngọn đuôi dao động mạnh hơn gốc', trackRange(sec, 'tail_4', 1) >= trackRange(sec, 'tail_1', 1) - 0.01);
  check('secondary: tạo track ear_L', !!sec.tracks.ear_L);
  check('secondary: tai dao động thật', trackRange(sec, 'ear_L', 1) > 0.5, `range=${trackRange(sec, 'ear_L', 1).toFixed(2)}°`);
  check('secondary: tạo track horn_L', !!sec.tracks.horn_L);
  check('secondary: xương chính không đổi', JSON.stringify(sec.tracks.hips) === before);
  // Trên clip đã có đuôi (TailSwipe): cộng thêm, không xóa motion gốc
  const ts = CLIPS15.TailSwipe(PROFILE_MONSTER4, { fps: 30 });
  const tsPeak = trackPeak(ts, 'tail_4');
  const ts2 = addSecondaryMotion(ts, PROFILE_MONSTER4, {});
  check('secondary trên TailSwipe: giữ motion đuôi gốc', trackPeak(ts2, 'tail_4') >= tsPeak * 0.9,
    `gốc=${tsPeak.toFixed(1)}° sau=${trackPeak(ts2, 'tail_4').toFixed(1)}°`);
}
{
  // smoothClip: giữ peak >= 90% trên mọi track, giữ số mẫu, loop vẫn kín
  for (const [label, clip] of [
    ['Attack', CLIPS14.Attack(PROFILE_HUMAN, { fps: 30 })],
    ['Walk', CLIPS13.Walk(PROFILE_HUMAN, { fps: 30 })],
    ['Slam', CLIPS15.Slam(PROFILE_MONSTER4, { fps: 30 })],
    ['Gallop', CLIPS16.Gallop(PROFILE_QUAD, { fps: 30 })],
  ]) {
    const sm = smoothClip(clip);
    check(`smoothClip ${label}: đủ mẫu`, sm.tracks.hips.times.length === clip.tracks.hips.times.length);
    let okPeak = true, worst = 1;
    for (const bn of Object.keys(clip.tracks)) {
      const o = trackPeak(clip, bn), n = trackPeak(sm, bn);
      if (o > 0) { worst = Math.min(worst, n / o); if (n < 0.9 * o) okPeak = false; }
    }
    check(`smoothClip ${label}: peak giữ >= 90%`, okPeak, `tỉ lệ tệ nhất=${(worst * 100).toFixed(1)}%`);
    if (label === 'Walk' || label === 'Gallop') {
      check(`smoothClip ${label}: loop vẫn < 2°`, loopError(sm) < 2, `sai lệch=${loopError(sm).toFixed(4)}°`);
    }
    check(`smoothClip ${label}: procedural=true`, sm.procedural === true);
  }
  // smoothClip làm mượt thật: Attack có keyframe sắc -> độ gồ ghề giảm
  const atk = CLIPS14.Attack(PROFILE_HUMAN, { fps: 30 });
  const rough = (tr) => tr.rotationsDeg.slice(2).reduce((s, r, i) =>
    s + Math.abs(r[1] - 2 * tr.rotationsDeg[i + 1][1] + tr.rotationsDeg[i][1]), 0);
  const smAtk = smoothClip(atk);
  check('smoothClip Attack: giảm gồ ghề shoulder_R',
    rough(smAtk.tracks.shoulder_R) <= rough(atk.tracks.shoulder_R) + 1e-9,
    `trước=${rough(atk.tracks.shoulder_R).toFixed(1)} sau=${rough(smAtk.tracks.shoulder_R).toFixed(1)}`);
}

// ---------------------------------------------------------------------------
// Tổng kết + kích thước file
// ---------------------------------------------------------------------------
console.log('\n--- kích thước file ---');
for (const f of ['13-clip-idle-walk-run.js', '14-clip-attack.js', '15-clip-monster.js',
  '16-clip-quadruped.js', '17-clip-nonhuman.js', '18-smoothing-secondary.js']) {
  const p = join(HERE, f);
  const buf = readFileSync(p);
  const lines = buf.toString('utf8').split('\n').length;
  console.log(`${f}: ${buf.length} B, ${lines} dòng`);
}
console.log(`\nKẾT QUẢ: ${pass} PASS / ${fail} FAIL`);
if (failures.length) { console.log('FAIL chi tiết:'); for (const f of failures) console.log(` - ${f}`); }
process.exit(fail ? 1 : 0);
