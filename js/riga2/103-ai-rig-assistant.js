// 103-ai-rig-assistant.js — RIGA 2.4 (vuot 2.060 muc): cua so "AI Rig Assistant"
//   12 tinh nang gom trong 1 cua so rieng. CHI LOGIC THUAN — integrator noi UI sau;
//   KHONG DOM, KHONG three, KHONG fetch, KHONG key, node-safe, ES module.
//
// NOI THAT VE "AI" (doc truoc khi dung / truoc khi noi UI):
//   Trang web nay KHONG co model AI / cloud / API key. Khong co tinh nang nao
//   duoi day chay bang mot model hoc may duoc huan luyen rieng. Moi tinh nang
//   chi duoc ghi la lam duoc khi no chay bang MOT TRONG:
//     (a) do that tren vertex mesh cua user (module 72-mesh-rig),
//     (b) MediaPipe PoseLandmarker chay local tren may user qua CDN
//         (module 72-ai-rig — chi khi user tai anh/video len; trong node
//         tra available:false vi khong co trinh duyet),
//     (c) thuat toan heuristic + bang hieu chuan tu so do that (module 07,
//         27, 68, 81, 83-86, 90-91, 95-97).
//   Moi ham tra them `runsOn` ghi ro chay bang gi, va `available`:
//   cai nao that su can model huan luyen rieng / backend / key (vd goi y
//   skeleton tu mo ta van ban tu nhien, tu sinh rig tu anh 2D khong co mesh)
//   thi tra {available:false, reason} — KHONG gia vo, KHONG ghi "AI" cho
//   mot nut bam gia. Xem aiAssistantCapabilities() o cuoi file.
//
// Quy uoc du lieu (giong cac module 27/28/96):
//   mesh     = { positions: [[x,y,z],...] (m), indices?: [i0,i1,i2,...] }
//   skeleton = { bones: [{ name, parent, pos:[x,y,z] (m, tuyet doi),
//              lengthM, role?, deform? }] }
//   weights  = { vertexIndex: { boneName: w } }, w 0..1, tong moi dinh ~ 1.
//   clip     = { name?, fps?, frames: [{ boneName: [rx,ry,rz] (do) }] }
//              hoac { tracks: { boneName: [{ t, rot:[rx,ry,rz] }] } }.
//   rig      = { skeleton?, mesh?, weights?, clip? }
// Don vi met / do / mm tuy truong ghi ro. Khong mutate input: cac ham
//   apply* tra ban moi.
//
// Dung lai (import, chi doc / goi, KHONG sua): 07, 19, 27, 68, 72,
//   72-ai-rig, 81, 83, 86, 90, 91, 95, 96 + PROFILE 03/04/05/06.

import { suggestBonePositions } from './07-measure-landmarks.js';
import { normalizeBoneName } from './19-retarget.js';
import { createSkeleton, profileToSkeleton } from './27-bone-factory.js';
import { PROFILE as HUMAN_PROFILE } from './03-profiles-human.js';
import { PROFILE as QUADRUPED_PROFILE } from './04-profiles-quadruped.js';
import { PROFILE as MONSTER_PROFILE } from './05-profiles-monster.js';
import { CHIBI_PROFILE } from './06-profiles-nonhuman.js';
import { derivePolePos, createIkState } from './68-ikfk-global.js';
import { measureFromVertices } from './72-mesh-rig.js';
import { poseLandmarksToBoneSuggestions, aiAssistStatus } from './72-ai-rig.js';
import { normalizeWeightsMeasured } from './81-weight-edit.js';
import { measureJointVolume } from './83-skin-compare.js';
import { measureLimbStretch, deformationHeatmap, applyStretchClamp, heatmapColor } from './86-skin-slide-stretch.js';
import { PHYSIOLOGICAL_LIMITS_90 } from './90-error-checks.js';
import { runAllErrorChecks, fixAllFixable } from './91-error-fixes.js';
import { checkBoneDirections, checkMirrorSymmetry, fixBoneDirections } from './95-bone-setup.js';
import { bindHeatDiffusion, bindDistanceWeighted, boneSegmentsOf, distToSegment, auditBind } from './96-skin-bind.js';

// ---------------------------------------------------------------------------
// Tien ich so hoc (thuan)
// ---------------------------------------------------------------------------
function isVec3(v) { return Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n)); }
function clone(v) { return JSON.parse(JSON.stringify(v)); }
function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function scaleV(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function len(a) { return Math.hypot(a[0], a[1], a[2]); }
function dist(a, b) { return len(sub(a, b)); }
function norm(a) { const l = len(a); return l < 1e-12 ? [0, 0, 0] : scaleV(a, 1 / l); }
function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }
function round3(x) { return Math.round(x * 1000) / 1000; }
function round1(x) { return Math.round(x * 10) / 10; }
function byteSizeOf(v) { return new TextEncoder().encode(JSON.stringify(v)).length; }
function median(a) { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; }

export const RUNS_ON = Object.freeze({
  measure: 'do vertex that (module 72-mesh-rig) + ti le hinh hoc',
  measureBbox: 'do bbox that (module 07-measure-landmarks)',
  mediapipe: 'MediaPipe PoseLandmarker chay local tren may user (module 72-ai-rig) + do vertex that',
  template: 'bang mau skeleton theo ti le do duoc + module 27-bone-factory',
  landmarkPlace: 'landmark do that + module 07 (suggestBonePositions)',
  heat: 'lan truyen nhiet tren do thi ke (module 96-skin-bind: bindHeatDiffusion)',
  weightFix: 'kiem weight module 81/90 + thuat toan sua that (cat ro, normalize lai)',
  deform: 'do bien dang module 83/84/86 (keo gian truc, xep the tich, heatmap lech dinh)',
  errorCheck: 'bo kiem module 90/91/95 (hierarchy, huong xuong, doi xung, weight, clip)',
  ikfk: 'hinh hoc chuoi xuong + module 68-ikfk-global (derivePolePos/createIkState)',
  retarget: 'so khop ten + ti le xuong (module 19-retarget: normalizeBoneName)',
  compat: 'so khop xuong clip vs rig + gioi han sinh ly module 90',
  optimize: 'dem that: byte JSON, so xuong, so keyframe truoc/sau khi ap',
});

export const HONEST_AI_NOTE = 'Cua so nay khong co model AI/cloud/key. "AI" o day la do that + '
  + 'MediaPipe local + heuristic hoc tu so do that. Cai gi can model huan luyen rieng / '
  + 'backend / key thi ham tra available:false + reason, khong gia vo.';

// Danh sach 12 tinh nang cua cua so (de integrator ve UI + ghi README).
export const AI_ASSISTANT_FEATURES = Object.freeze([
  { id: 1, key: 'character', name: 'AI Character Analysis', runsOn: RUNS_ON.measure },
  { id: 2, key: 'joints', name: 'AI Joint Detection', runsOn: RUNS_ON.mediapipe },
  { id: 3, key: 'skeleton', name: 'AI Skeleton Recommendation', runsOn: RUNS_ON.template },
  { id: 4, key: 'placement', name: 'AI Bone Placement', runsOn: RUNS_ON.landmarkPlace },
  { id: 5, key: 'weightPredict', name: 'AI Weight Prediction', runsOn: RUNS_ON.heat },
  { id: 6, key: 'weightCorrect', name: 'AI Weight Correction', runsOn: RUNS_ON.weightFix },
  { id: 7, key: 'deform', name: 'AI Deformation Analysis', runsOn: RUNS_ON.deform },
  { id: 8, key: 'errors', name: 'AI Rig Error Detection', runsOn: RUNS_ON.errorCheck },
  { id: 9, key: 'ikfk', name: 'AI IK/FK Setup Recommendation', runsOn: RUNS_ON.ikfk },
  { id: 10, key: 'retarget', name: 'AI Retarget Mapping', runsOn: RUNS_ON.retarget },
  { id: 11, key: 'compat', name: 'AI Animation Compatibility', runsOn: RUNS_ON.compat },
  { id: 12, key: 'optimize', name: 'AI Rig Optimization', runsOn: RUNS_ON.optimize },
]);

// ---------------------------------------------------------------------------
// 0. Kha nang that / khong co — noi that, khong gia vo
// ---------------------------------------------------------------------------
export function aiAssistantCapabilities() {
  return {
    note: HONEST_AI_NOTE,
    available: AI_ASSISTANT_FEATURES.map((f) => ({ ...f, available: true })),
    unavailable: [
      {
        key: 'textToRig',
        name: 'Goi y rig tu mo ta van ban tu nhien ("nhan vat mac ao dai, tay dai")',
        available: false,
        reason: 'Can model ngon ngu (LLM) huan luyen rieng / backend / API key — trang web tinh khong co.',
      },
      {
        key: 'photoOnlyRig',
        name: 'Tu sinh rig day du chi tu 1 anh 2D, khong co mesh',
        available: false,
        reason: 'Can model uoc luong dang 3D tu anh (vd SMPL) chay backend — MediaPipe chi cho landmark 2D/3D, khong du de dat xuong chinh xac.',
      },
      {
        key: 'cloudAutoRig',
        name: 'Auto-rig bang model AI tren cloud (upload mesh len server AI)',
        available: false,
        reason: 'Can backend + tai khoan dich vu AI — khong co trong trang web; duong thay the la do vertex that (module 72) + UniRig tren Colab.',
      },
    ],
    mediapipe: aiAssistStatus(),
  };
}

// ---------------------------------------------------------------------------
// Dung chung: chuan hoa clip ve {bone: {keys:[[rx,ry,rz]], keyCount, maxAmpDeg}}
// ---------------------------------------------------------------------------
export function normalizeClip(clip) {
  if (!clip || typeof clip !== 'object') return { bones: {}, totalKeys: 0 };
  const bones = {};
  const addKeys = (name, keys) => {
    const clean = (Array.isArray(keys) ? keys : []).map((k) => {
      if (Array.isArray(k)) return k.slice(0, 3).map(Number);
      if (k && Array.isArray(k.rot)) return k.rot.slice(0, 3).map(Number);
      if (k && Array.isArray(k.rotEuler)) return k.rotEuler.slice(0, 3).map(Number);
      if (k && typeof k === 'object') return [k.x ?? 0, k.y ?? 0, k.z ?? 0];
      return [0, 0, 0];
    }).filter((r) => r.every(Number.isFinite));
    if (!clean.length) return;
    let maxAmp = 0;
    for (const r of clean) for (const v of r) maxAmp = Math.max(maxAmp, Math.abs(v));
    bones[name] = { keys: clean, keyCount: clean.length, maxAmpDeg: round1(maxAmp) };
  };
  if (Array.isArray(clip.frames)) {
    const per = {};
    for (const fr of clip.frames) {
      if (!fr || typeof fr !== 'object') continue;
      for (const [name, rot] of Object.entries(fr)) {
        (per[name] = per[name] || []).push(Array.isArray(rot) ? rot : [0, 0, 0]);
      }
    }
    for (const [name, keys] of Object.entries(per)) addKeys(name, keys);
  }
  if (clip.tracks && typeof clip.tracks === 'object') {
    for (const [name, track] of Object.entries(clip.tracks)) addKeys(name, track);
  }
  const totalKeys = Object.values(bones).reduce((s, b) => s + b.keyCount, 0);
  return { bones, totalKeys };
}

function boneMap(skeleton) {
  const m = new Map();
  for (const b of skeleton?.bones || []) m.set(b.name, b);
  return m;
}
function boneTail(bone, skel) {
  if (!bone) return null;
  const map = boneMap(skel);
  const child = (skel?.bones || []).find((c) => c.parent === bone.name);
  if (child && isVec3(child.pos)) return [...child.pos];
  const parent = bone.parent ? map.get(bone.parent) : null;
  const dir = parent && isVec3(parent.pos) ? norm(sub(bone.pos, parent.pos)) : [0, 1, 0];
  return add(bone.pos, scaleV(dir, bone.lengthM || 0.1));
}
function roleOfBone(name) {
  const n = String(name).toLowerCase();
  // Gioi han ap cho XOAY CUA XUONG TAI KHOP DAU XUONG: lowerArm xoay tai
  // khuyu, lowerLeg xoay tai goi, upperLeg xoay tai hong, hand tai co tay...
  if (n.includes('elbow') || n.includes('khuu') || n.includes('lowerarm') || n.includes('forearm')) return 'elbow';
  if (n.includes('knee') || n.includes('goi') || n.includes('lowerleg') || n.includes('shin')) return 'knee';
  if (n.includes('wrist') || n.includes('co tay') || n.includes('hand')) return 'wrist';
  if (n.includes('ankle') || n.includes('co chan') || n.includes('foot') || n.includes('toe')) return 'ankle';
  if (n.includes('hip') || n.includes('hong') || n.includes('upperleg') || n.includes('thigh')) return 'hip';
  if (n.includes('shoulder') || n.includes('vai') || n.includes('upperarm')) return 'shoulder';
  if (n.includes('neck') || n.includes('co')) return 'neck';
  if (n.includes('spine') || n.includes('chest') || n.includes('cot song')) return 'spine';
  return null;
}

// Lat cat ngang theo Y: moi band {y, n, xMin, xMax, width, clusters}
function yBands(positions, bandH = 0.02) {
  const ys = positions.map((p) => p[1]);
  const minY = Math.min(...ys); const maxY = Math.max(...ys);
  const bands = [];
  for (let y = minY; y < maxY; y += bandH) {
    const pts = positions.filter((p) => p[1] >= y && p[1] < y + bandH);
    if (!pts.length) continue;
    const xs = pts.map((p) => p[0]);
    const sorted = [...xs].sort((a, b) => a - b);
    const clusters = [[sorted[0]]];
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i] - sorted[i - 1] > 0.06) clusters.push([]);
      clusters[clusters.length - 1].push(sorted[i]);
    }
    bands.push({
      y: y + bandH / 2, n: pts.length,
      xMin: Math.min(...xs), xMax: Math.max(...xs),
      width: Math.max(...xs) - Math.min(...xs),
      clusters: clusters.map((c) => ({ n: c.length, min: c[0], max: c[c.length - 1] })),
    });
  }
  return { bands, minY, maxY, heightM: maxY - minY };
}

// ---------------------------------------------------------------------------
// 1. AI Character Analysis — phan tich nhan vat tu mesh that
// ---------------------------------------------------------------------------
export function analyzeCharacter(mesh) {
  const runsOn = RUNS_ON.measure;
  const positions = mesh?.positions;
  if (!Array.isArray(positions) || positions.length < 20 || !positions.every(isVec3)) {
    return { available: false, runsOn, status: 'unavailable', value: null,
      details: { reason: 'Can mesh.positions (toi thieu 20 vertex hop le) de do.' } };
  }
  const { bands, minY, maxY, heightM: H } = yBands(positions);
  const xs = positions.map((p) => p[0]); const zs = positions.map((p) => p[2]);
  const widthM = Math.max(...xs) - Math.min(...xs);
  const depthM = Math.max(...zs) - Math.min(...zs);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;

  // Co: band hep nhat trong 35% tren, TRU 5% dinh dau (band chop dau co
  // be rong ~0 — khong phai co). Giong quy uoc module 72 (loai band gan dinh).
  const topBands = bands.filter((b) => b.y > maxY - 0.35 * H && b.y < maxY - 0.05 * H && b.n >= 6);
  const neckBand = topBands.length ? topBands.reduce((a, b) => (b.width < a.width ? b : a)) : null;
  const neckY = neckBand ? neckBand.y : maxY - 0.12 * H;
  const headHeightM = Math.max(0, maxY - neckY);
  const headRatio = H > 0 ? headHeightM / H : 0;

  // Crotch: band dau tien tu duoi len (tren 30% H) chi con 1 cum X dang ke.
  let crotchY = null;
  for (const b of bands) {
    if (b.y < minY + 0.30 * H) continue;
    const sig = b.clusters.filter((c) => c.n >= 4);
    if (sig.length === 1 && b.n >= 8) { crotchY = b.y; break; }
  }
  const legLengthM = crotchY !== null ? crotchY - minY : null;
  const legRatio = legLengthM !== null ? legLengthM / H : null;

  // Vai: trung vi be rong cac band than trong khoang 0.78H..0.88H — chi
  // tinh band co be rong o tam than (< 0.5 m tren nguoi 1.8 m) de loai
  // band tay ngang (rong ~1.9 m) va band co hep.
  const shoulderBands = bands.filter((b) => b.y >= minY + 0.78 * H && b.y <= minY + 0.88 * H && b.n >= 6);
  const torsoLike = shoulderBands.filter((b) => b.width < 0.5).map((b) => b.width);
  const shoulderWidthM = torsoLike.length ? median(torsoLike)
    : shoulderBands.length ? median(shoulderBands.map((b) => b.width)) : null;
  const shoulderRatio = shoulderWidthM !== null ? shoulderWidthM / H : null;

  // Doi xung: so sanh be rong trai/phai tung band quanh cx.
  let symSum = 0; let symN = 0;
  for (const b of bands) {
    if (b.n < 6) continue;
    const l = cx - b.xMin; const r = b.xMax - cx;
    if (l + r < 1e-6) continue;
    symSum += 1 - Math.abs(l - r) / (l + r); symN += 1;
  }
  const symmetry01 = symN ? symSum / symN : 0;

  // Phan loai dang (nguong ghi ro, khong doan mo).
  let form = 'humanoid'; let formReason = 'dang dung, ti le dau/chan binh thuong';
  if (depthM > 1.15 * H) { form = 'quadruped'; formReason = `chieu sau ${round3(depthM)} m > 1.15 x chieu cao ${round3(H)} m — than nam ngang`; }
  else if (headRatio >= 0.15) { form = 'chibi'; formReason = `dau chiem ${(headRatio * 100).toFixed(0)}% chieu cao (>= 15%)`; }
  else if (H >= 2.0 || (shoulderRatio !== null && shoulderRatio >= 0.34 && headRatio >= 0.11)) {
    form = 'monster'; formReason = H >= 2.0 ? `cao ${round3(H)} m (>= 2.0 m)` : 'vai rong + dau to so voi nguoi thuong';
  }
  const confidence = clamp(0.55 + 0.25 * symmetry01 + (crotchY !== null ? 0.1 : 0) + (neckBand ? 0.1 : 0), 0, 0.98);

  // Landmark phu tu module 72 (neu do duoc) — khong bat buoc.
  // Chu y: measureFromVertices nhan mang PHANG [x0,y0,z0, x1,y1,z1, ...]
  // (theo test-72), khong phai mang [[x,y,z]] nhu module 96/81.
  let landmarks72 = null;
  try {
    const m72 = measureFromVertices(positions.flat());
    if (m72 && m72.ok) landmarks72 = m72.landmarks;
  } catch { /* giu null, phan tich band van dung duoc */ }

  const measurements = {
    heightM: round3(H), widthM: round3(widthM), depthM: round3(depthM),
    headHeightM: round3(headHeightM), headRatio: round3(headRatio),
    legLengthM: legLengthM !== null ? round3(legLengthM) : null,
    legRatio: legRatio !== null ? round3(legRatio) : null,
    shoulderWidthM: shoulderWidthM !== null ? round3(shoulderWidthM) : null,
    shoulderRatio: shoulderRatio !== null ? round3(shoulderRatio) : null,
    symmetry01: round3(symmetry01), vertexCount: positions.length,
  };
  return {
    available: true, runsOn, status: 'ok',
    value: { form, confidence: round3(confidence), ...measurements },
    details: { form, formReason, measurements, landmarks72: landmarks72 ? Object.keys(landmarks72) : [],
      warnings: [
        ...(crotchY === null ? ['Khong tim duoc crotch (chan dinh nhau / ao choang) — legRatio null.'] : []),
        ...(neckBand ? [] : ['Khong tim duoc band co ro — headRatio uoc luong.']),
        ...(symmetry01 < 0.9 ? [`Doi xung thap (${symmetry01.toFixed(2)}) — mesh co the lech / pose khong T-pose.`] : []),
      ] },
  };
}

// ---------------------------------------------------------------------------
// 2. AI Joint Detection — nhan dien khop tu landmark do that (+ MediaPipe)
// ---------------------------------------------------------------------------
export const EXPECTED_JOINTS = Object.freeze([
  'hips', 'spine', 'chest', 'neck', 'head',
  'shoulder_L', 'shoulder_R', 'elbow_L', 'elbow_R', 'wrist_L', 'wrist_R',
  'hip_L', 'hip_R', 'knee_L', 'knee_R', 'ankle_L', 'ankle_R',
]);

// Anh xa ten khop cua 72-mesh-rig -> ten khop chuan o day.
const LANDMARK72_TO_JOINT = {
  hipsCenter: 'hips', hipCenter: 'hips',
  spine: 'spine', chest: 'chest', neck: 'neck',
  headCenter: 'head', headTop: null,
  shoulder_L: 'shoulder_L', shoulder_R: 'shoulder_R',
  elbow_L: 'elbow_L', elbow_R: 'elbow_R',
  wrist_L: 'wrist_L', wrist_R: 'wrist_R',
  hip_L: 'hip_L', hip_R: 'hip_R',
  knee_L: 'knee_L', knee_R: 'knee_R',
  ankle_L: 'ankle_L', ankle_R: 'ankle_R',
};

export function detectJoints(mesh, opts = {}) {
  const runsOn = opts.poseLandmarks ? RUNS_ON.mediapipe : RUNS_ON.measure;
  const positions = mesh?.positions;
  const joints = {}; const missing = []; const sources = [];
  if (Array.isArray(positions) && positions.length >= 20 && positions.every(isVec3)) {
    try {
      // Module 72 nhan mang phang [x0,y0,z0,...] — doi tu [[x,y,z]].
      const m = measureFromVertices(positions.flat());
      if (m && m.ok) {
        for (const [lmName, lm] of Object.entries(m.landmarks || {})) {
          const j = LANDMARK72_TO_JOINT[lmName];
          if (j && lm && isVec3(lm.pos)) {
            joints[j] = { pos: [...lm.pos], confidence: round3(lm.confidence ?? 0.7), source: 'vertex:72-mesh-rig' };
          }
        }
        sources.push('vertex:72-mesh-rig');
      } else {
        sources.push(`vertex:72-mesh-rig that bai (${(m?.errors || ['?']).join('; ')})`);
      }
    } catch (e) { sources.push(`vertex:72-mesh-rig loi: ${e.message}`); }
  }
  // MediaPipe: chi khi user dua landmarks anh/video len.
  if (Array.isArray(opts.poseLandmarks) && opts.poseLandmarks.length >= 33) {
    try {
      const heightM = opts.heightM || (positions ? (Math.max(...positions.map((p) => p[1])) - Math.min(...positions.map((p) => p[1]))) : 1.7);
      const s = poseLandmarksToBoneSuggestions(opts.poseLandmarks, { heightM });
      if (s && s.ok) {
        // poseLandmarksToBoneSuggestions tra joints (neu co); giu ket qua vertex
        // khi MediaPipe khong cho joint nao tot hon.
        for (const [jName, j] of Object.entries(s.joints || {})) {
          const key = LANDMARK72_TO_JOINT[jName] || jName;
          if (j && isVec3(j.pos || j)) {
            const pos = isVec3(j.pos) ? j.pos : j;
            const conf = typeof j.confidence === 'number' ? j.confidence : 0.8;
            if (!joints[key] || conf > joints[key].confidence) {
              joints[key] = { pos: [...pos], confidence: round3(conf), source: 'mediapipe:72-ai-rig' };
            }
          }
        }
        sources.push('mediapipe:72-ai-rig (landmarks user dua len)');
      } else {
        sources.push(`mediapipe: loi (${(s?.errors || ['?']).join('; ')})`);
      }
    } catch (e) { sources.push(`mediapipe: loi: ${e.message}`); }
  } else if (opts.poseLandmarks) {
    sources.push('mediapipe: bo qua — can du 33 landmark, nhan duoc '
      + `${Array.isArray(opts.poseLandmarks) ? opts.poseLandmarks.length : 0}`);
  }
  if (!Object.keys(joints).length) {
    return { available: false, runsOn, status: 'unavailable', value: null,
      details: { reason: 'Khong tim duoc khop nao: can mesh.positions hop le, hoac 33 landmark MediaPipe tu anh/video.',
        sources, missing: [...EXPECTED_JOINTS] } };
  }
  for (const j of EXPECTED_JOINTS) if (!joints[j]) missing.push(j);
  const found = Object.keys(joints).length;
  const meanConf = found ? Object.values(joints).reduce((s, j) => s + j.confidence, 0) / found : 0;
  return {
    available: true, runsOn, status: missing.length ? 'partial' : 'ok',
    value: { foundCount: found, expectedCount: EXPECTED_JOINTS.length,
      meanConfidencePct: round1(meanConf * 100), missing },
    details: { joints, missing, sources,
      note: 'Khop trong silhouette (vai/hong) chi uoc luong den mep than + prior nhe — xem module 72.' },
  };
}

// ---------------------------------------------------------------------------
// 3. AI Skeleton Recommendation — goi y + ap dung mau skeleton
// ---------------------------------------------------------------------------
const SKELETON_TEMPLATES = {
  humanoid: {
    template: 'humanoid', profile: HUMAN_PROFILE,
    note: 'Nguoi dung 2 tay 2 chan; danh sach xuong lay dung tu profile module 03.',
  },
  chibi: {
    template: 'chibi', profile: CHIBI_PROFILE,
    note: 'Chibi: cung khung nhu nguoi nhung tay/chan ngan, dau to — ti le lay theo chieu cao do duoc (profile module 06).',
  },
  quadruped: {
    template: 'quadruped', profile: QUADRUPED_PROFILE,
    note: '4 chan: 2 chan truoc + 2 chan sau x 3 xuong + cot song + co + dau + duoi (profile module 04).',
  },
  monster: {
    template: 'monster', profile: MONSTER_PROFILE,
    note: 'Quai: khung nguoi + phan phu (sung/duoi/canh tuy profile) (module 05).',
  },
};

export function recommendSkeleton(analysis) {
  const runsOn = RUNS_ON.template;
  const a = analysis?.value || analysis || {};
  const form = a.form || 'humanoid';
  const t = SKELETON_TEMPLATES[form] || SKELETON_TEMPLATES.humanoid;
  const heightM = typeof a.heightM === 'number' ? a.heightM : null;
  const bones = Array.isArray(t.profile?.bones) ? t.profile.bones.map((b) => b.name) : [];
  return {
    available: true, runsOn, status: 'ok',
    value: { form, template: t.template, boneCount: bones.length, bones,
      heightM, profileId: t.profile?.id || t.template },
    details: { note: t.note, formReason: analysis?.details?.formReason || null,
      profileBoneCount: bones.length },
  };
}

export function applySkeletonRecommendation(recommendation, opts = {}) {
  const runsOn = RUNS_ON.template;
  const rec = recommendation?.value || recommendation;
  if (!rec || !Array.isArray(rec.bones) || !rec.bones.length) {
    return { available: false, runsOn, status: 'unavailable', value: null,
      details: { reason: 'Can ket qua recommendSkeleton() de ap dung.' } };
  }
  const t = SKELETON_TEMPLATES[rec.template] || SKELETON_TEMPLATES.humanoid;
  const profile = t.profile;
  const heightM = opts.heightM || rec.heightM || profile?.heightM || 1.8;
  // Profile 03-06 luu pos TUONG DOI (offset tu parent) — dung
  // profileToSkeleton (module 27) giai ve tuyet doi, roi scale theo
  // chieu cao do duoc. KHONG dung truc tiep b.pos nhu tuyet doi.
  let skeleton;
  try {
    const base = profileToSkeleton(profile);
    const scale = profile?.heightM ? heightM / profile.heightM : 1;
    const bones = base.bones.map((b) => ({
      ...clone(b),
      pos: [b.pos[0] * scale, b.pos[1] * scale, b.pos[2] * scale],
      lengthM: b.lengthM * scale,
    }));
    skeleton = createSkeleton(bones, { id: `${t.template}-recommended`, heightM });
  } catch (e) {
    return { available: false, runsOn, status: 'error', value: null, details: { reason: e.message } };
  }
  const got = skeleton.bones.length;
  const expected = Array.isArray(profile?.bones) ? profile.bones.length : got;
  return {
    available: true, runsOn, status: got === expected ? 'ok' : 'partial',
    value: { skeleton, boneCount: got, expectedBoneCount: expected, heightM: round3(heightM) },
    details: { template: t.template, note: 'Skeleton tao that tu profile module 03-06, scale theo chieu cao do duoc.' },
  };
}

// ---------------------------------------------------------------------------
// 4. AI Bone Placement — goi y vi tri dat xuong + ap dung
// ---------------------------------------------------------------------------
// Ten xuong -> ten landmark khop (module 72) de lay vi tri do that.
// Ca 2 cach dat ten: lowerArm/upperLeg/lowerLeg (profile 03-06) va
// forearm/thigh/shin (ten ngan thuong dung).
const BONE_TO_LANDMARK = {
  shoulder_L: 'shoulder_L', shoulder_R: 'shoulder_R',
  upperArm_L: 'shoulder_L', upperArm_R: 'shoulder_R',
  lowerArm_L: 'elbow_L', lowerArm_R: 'elbow_R',
  forearm_L: 'elbow_L', forearm_R: 'elbow_R',
  hand_L: 'wrist_L', hand_R: 'wrist_R',
  upperLeg_L: 'hip_L', upperLeg_R: 'hip_R',
  thigh_L: 'hip_L', thigh_R: 'hip_R',
  lowerLeg_L: 'knee_L', lowerLeg_R: 'knee_R',
  shin_L: 'knee_L', shin_R: 'knee_R',
  foot_L: 'ankle_L', foot_R: 'ankle_R',
  hips: 'hips', spine: 'spine', chest: 'chest', neck: 'neck', head: 'head',
};

export function suggestBonePlacement(mesh, skeleton, opts = {}) {
  const runsOn = RUNS_ON.landmarkPlace;
  if (!skeleton || !Array.isArray(skeleton.bones) || !skeleton.bones.length) {
    return { available: false, runsOn, status: 'unavailable', value: null,
      details: { reason: 'Can skeleton.bones de goi y vi tri dat xuong.' } };
  }
  // Landmark do that (neu co mesh) — nguon chinh cua goi y.
  let landmarks = {};
  let landmarkSource = 'none';
  if (mesh?.positions) {
    const det = detectJoints(mesh, opts);
    if (det.available) { landmarks = det.details.joints; landmarkSource = 'vertex:72-mesh-rig'; }
  }
  // Neu co profile + landmark dang 07 thi dung suggestBonePositions (07).
  // suggestBonePositions doc landmark theo ten cua BONE_LANDMARK_MAP (07):
  // hipsCenter / headCenter / shoulder_L / elbow_L / ...
  let suggested07 = null;
  if (opts.profile && landmarks && Object.keys(landmarks).length) {
    try {
      const lm07 = { heightM: opts.heightM };
      for (const [joint, j] of Object.entries(landmarks)) {
        const key = joint === 'hips' ? 'hipsCenter' : joint === 'head' ? 'headCenter' : joint;
        lm07[key] = j.pos;
      }
      suggested07 = suggestBonePositions(opts.profile, lm07);
    } catch { suggested07 = null; }
  }
  const suggestions = {};
  let fromLandmark = 0; let fromTemplate = 0;
  const map = boneMap(skeleton);
  for (const bone of skeleton.bones) {
    const lmName = BONE_TO_LANDMARK[bone.name];
    let head = null; let source = 'template';
    if (lmName && landmarks[lmName]) { head = [...landmarks[lmName].pos]; source = landmarkSource; fromLandmark += 1; }
    else if (suggested07 && suggested07[bone.name]) { head = [...suggested07[bone.name]]; source = 'module-07:suggestBonePositions'; fromLandmark += 1; }
    else { head = [...bone.pos]; fromTemplate += 1; }
    const child = skeleton.bones.find((c) => c.parent === bone.name);
    // Tail = head + huong toi khop ke tiep (bo qua xuong noi ngan nhu
    // shoulder: head cua upperArm trung voi shoulder) * do dai xuong.
    // Tim hau due dau tien cach head > 5 cm de lay huong that.
    let dir = null;
    const queue = child ? [child] : [];
    const seen = new Set();
    while (queue.length) {
      const cur = queue.shift();
      if (seen.has(cur.name)) continue;
      seen.add(cur.name);
      const curHead = suggestions[cur.name]?.head || cur.pos;
      if (dist(curHead, head) > 0.05) { dir = norm(sub(curHead, head)); break; }
      for (const g of skeleton.bones.filter((c) => c.parent === cur.name)) queue.push(g);
    }
    if (!dir) {
      dir = bone.parent && map.get(bone.parent)
        ? norm(sub(head, map.get(bone.parent).pos)) : [0, 1, 0];
    }
    const tail = add(head, scaleV(dir, bone.lengthM || 0.1));
    suggestions[bone.name] = {
      head, tail, source,
      confidence: source === 'template' ? 0.5 : (landmarks[lmName]?.confidence ?? 0.7),
      deviationMm: round1(dist(head, bone.pos) * 1000),
    };
  }
  const devs = Object.values(suggestions).map((s) => s.deviationMm);
  return {
    available: true, runsOn, status: 'ok',
    value: { boneCount: skeleton.bones.length, fromLandmark, fromTemplate,
      maxDeviationMm: Math.max(...devs, 0), meanDeviationMm: round1(devs.reduce((a, b) => a + b, 0) / Math.max(devs.length, 1)) },
    details: { suggestions, landmarkSource,
      note: 'Goi y = vi tri landmark do that; xuong khong do duoc giu vi tri template (ghi ro source).' },
  };
}

export function applyBonePlacement(suggestion, skeleton) {
  const runsOn = RUNS_ON.landmarkPlace;
  const sugg = suggestion?.details?.suggestions;
  if (!sugg || !skeleton?.bones) {
    return { available: false, runsOn, status: 'unavailable', value: null,
      details: { reason: 'Can ket qua suggestBonePlacement() + skeleton goc.' } };
  }
  const bones = skeleton.bones.map((b) => (sugg[b.name]
    ? { ...clone(b), pos: [...sugg[b.name].head] } : clone(b)));
  const next = createSkeleton(bones);
  // Do lai do lech sau khi dat: phai ~0 vi da gan dung vi tri goi y.
  let maxDevMm = 0;
  for (const b of next.bones) {
    if (sugg[b.name]) maxDevMm = Math.max(maxDevMm, dist(b.pos, sugg[b.name].head) * 1000);
  }
  return {
    available: true, runsOn, status: 'ok',
    value: { skeleton: next, placedCount: Object.keys(sugg).length, maxDeviationAfterMm: round3(maxDevMm) },
    details: { note: 'Dat xuong theo goi y that; do lech sau khi dat do lai tren skeleton moi.' },
  };
}

// ---------------------------------------------------------------------------
// 5. AI Weight Prediction — du doan weight bang lan truyen nhiet (module 96)
// ---------------------------------------------------------------------------
export function predictWeights(mesh, skeleton, opts = {}) {
  const runsOn = RUNS_ON.heat;
  if (!mesh?.positions || !skeleton?.bones?.length) {
    return { available: false, runsOn, status: 'unavailable', value: null,
      details: { reason: 'Can mesh.positions + skeleton.bones de du doan weight.' } };
  }
  let result; let method = 'heat';
  try {
    result = bindHeatDiffusion(mesh, skeleton, {
      iterations: opts.iterations ?? 20,
      diffusion: opts.diffusion ?? 0.5,
      maxInfluences: opts.maxInfluences ?? 4,
    });
  } catch (e) {
    // Heat can indices/kNN; neu that bai thi roi ve distance-weighted (van la do that).
    try {
      result = bindDistanceWeighted(mesh, skeleton, { k: opts.maxInfluences ?? 4 });
      method = 'distance-weighted-fallback';
    } catch (e2) {
      return { available: false, runsOn, status: 'error', value: null,
        details: { reason: `heat: ${e.message}; distance: ${e2.message}` } };
    }
  }
  const weights = result.weights || {};
  // Heatmap du doan: moi dinh -> xuong anh huong manh nhat + mau theo do manh.
  const heatmap = {};
  let maxSumError = 0;
  for (const [vi, entry] of Object.entries(weights)) {
    const sum = Object.values(entry).reduce((a, b) => a + b, 0);
    maxSumError = Math.max(maxSumError, Math.abs(sum - 1));
    let topBone = null; let topW = -1;
    for (const [b, w] of Object.entries(entry)) if (w > topW) { topW = w; topBone = b; }
    const rgb = heatmapColor(topW);
    heatmap[vi] = { bone: topBone, weight: round3(topW),
      color: `#${rgb.map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('')}` };
  }
  return {
    available: true, runsOn, status: result.unboundVertices > 0 ? 'partial' : 'ok',
    value: { weights, heatmap, method,
      boundVertices: result.boundVertices, unboundVertices: result.unboundVertices,
      vertexCount: result.vertexCount, maxSumError: round3(maxSumError),
      smoothness: result.smoothnessAfter ?? null },
    details: { note: 'Heat diffusion la mo phong lan weight tren do thi ke (module 96) — KHONG phai giai PDE nhiet that; xem ghi chu module 96.' },
  };
}

export function applyWeightPrediction(prediction) {
  const runsOn = RUNS_ON.heat;
  const weights = prediction?.value?.weights;
  if (!weights) {
    return { available: false, runsOn, status: 'unavailable', value: null,
      details: { reason: 'Can ket qua predictWeights() de ap dung.' } };
  }
  let maxSumError = 0; let checked = 0;
  for (const entry of Object.values(weights)) {
    const sum = Object.values(entry).reduce((a, b) => a + b, 0);
    maxSumError = Math.max(maxSumError, Math.abs(sum - 1)); checked += 1;
  }
  return {
    available: true, runsOn, status: maxSumError <= 0.01 ? 'ok' : 'partial',
    value: { weights: clone(weights), vertexCount: checked, maxSumError: round3(maxSumError),
      allNormalized: maxSumError <= 0.01 },
    details: { note: 'Ap dung = gan dung weight du doan; tong moi dinh do lai, phai ~1.' },
  };
}

// ---------------------------------------------------------------------------
// 6. AI Weight Correction — tim + sua dinh weight loi
// ---------------------------------------------------------------------------
export function findWeightErrors(mesh, skeleton, weights, opts = {}) {
  const runsOn = RUNS_ON.weightFix;
  if (!mesh?.positions || !skeleton?.bones?.length || !weights) {
    return { available: false, runsOn, status: 'unavailable', value: null,
      details: { reason: 'Can mesh + skeleton + weights de tim loi.' } };
  }
  const tol = opts.tolerance ?? 0.01;
  const maxDistM = opts.maxDistanceM ?? 0.15;
  const maxInf = opts.maxInfluences ?? 4;
  const segments = boneSegmentsOf(skeleton);
  const segByName = new Map(segments.map((s) => [s.name, s]));
  const errors = { sumError: [], leak: [], zeroInfluence: [], tooMany: [] };
  for (let vi = 0; vi < mesh.positions.length; vi++) {
    const entry = weights[String(vi)] || {};
    const names = Object.keys(entry);
    const sum = names.reduce((s, b) => s + entry[b], 0);
    if (names.length === 0) { errors.zeroInfluence.push(vi); continue; }
    if (Math.abs(sum - 1) > tol) errors.sumError.push({ vertex: vi, sum: round3(sum) });
    if (names.length > maxInf) errors.tooMany.push({ vertex: vi, influences: names.length });
    // Ro: weight >= 0.1 vao xuong XA — xa o day la tuong doi: khoang cach
    // toi xuong do > maxDistM VA > 3 lan khoang cach toi xuong gan nhat.
    // (Khoang cach tuyet doi don thuan la sai: dinh be mat than cach truc
    // xuong song 0.19 m la binh thuong — xuong song chinh la xuong gan nhat.)
    let nearestD = Infinity;
    for (const seg of segments) nearestD = Math.min(nearestD, distToSegment(mesh.positions[vi], seg.head, seg.tail));
    for (const b of names) {
      const w = entry[b];
      const seg = segByName.get(b);
      if (seg && w >= 0.1) {
        const d = distToSegment(mesh.positions[vi], seg.head, seg.tail);
        if (d > maxDistM && d > 3 * nearestD) errors.leak.push({ vertex: vi, bone: b, weight: round3(w), distanceM: round3(d) });
      }
    }
  }
  const total = errors.sumError.length + errors.leak.length + errors.zeroInfluence.length + errors.tooMany.length;
  // Loi tong hop: Sigma|sum-1| + 0.5*so ro + so dinh 0 influence.
  let errorScore = errors.zeroInfluence.length + 0.5 * errors.leak.length;
  for (const e of errors.sumError) errorScore += Math.abs(e.sum - 1);
  return {
    available: true, runsOn, status: total ? 'ok' : 'ok',
    value: { totalBad: total, sumErrorCount: errors.sumError.length, leakCount: errors.leak.length,
      zeroCount: errors.zeroInfluence.length, tooManyCount: errors.tooMany.length,
      errorScore: round3(errorScore) },
    details: { errors, thresholds: { tolerance: tol, maxDistanceM: maxDistM, maxInfluences: maxInf } },
  };
}

export function correctWeights(mesh, skeleton, weights, opts = {}) {
  const runsOn = RUNS_ON.weightFix;
  const found = findWeightErrors(mesh, skeleton, weights, opts);
  if (!found.available) return found;
  const before = found.value;
  const maxDistM = opts.maxDistanceM ?? 0.15;
  const segments = boneSegmentsOf(skeleton);
  const fixed = clone(weights);
  const fixedVertices = new Set();
  const leakVertices = new Set(found.details.errors.leak.map((e) => e.vertex));
  for (const vi of leakVertices) {
    const entry = fixed[String(vi)];
    if (!entry) continue;
    let nearestD = Infinity;
    for (const seg of segments) nearestD = Math.min(nearestD, distToSegment(mesh.positions[vi], seg.head, seg.tail));
    for (const b of Object.keys(entry)) {
      const seg = segments.find((s) => s.name === b);
      if (seg && entry[b] >= 0.1 && distToSegment(mesh.positions[vi], seg.head, seg.tail) > maxDistM
        && distToSegment(mesh.positions[vi], seg.head, seg.tail) > 3 * nearestD) {
        delete entry[b]; fixedVertices.add(vi);
      }
    }
    if (!Object.keys(entry).length) {
      // Mat het influence sau khi cat ro -> gan xuong gan nhat.
      let best = null; let bestD = Infinity;
      for (const seg of segments) {
        const d = distToSegment(mesh.positions[vi], seg.head, seg.tail);
        if (d < bestD) { bestD = d; best = seg.name; }
      }
      if (best) { fixed[String(vi)] = { [best]: 1 }; fixedVertices.add(vi); }
    }
  }
  // Cat influence nho (<0.01) + normalize lai toan bo bang module 81.
  let normalized;
  try {
    const data = { positions: mesh.positions, weights: fixed };
    normalized = normalizeWeightsMeasured(data, { maxInfluences: opts.maxInfluences ?? 4 });
    for (const [vi, entry] of Object.entries(normalized.data.weights)) {
      const cleaned = {};
      for (const [b, w] of Object.entries(entry)) if (w >= 0.01) cleaned[b] = w;
      const s = Object.values(cleaned).reduce((a, b) => a + b, 0);
      if (s > 0) { for (const b of Object.keys(cleaned)) cleaned[b] = cleaned[b] / s; fixed[String(vi)] = cleaned; }
    }
  } catch (e) {
    // Fallback: normalize tay neu module 81 khong nhan du lieu.
    for (const [vi, entry] of Object.entries(fixed)) {
      const s = Object.values(entry).reduce((a, b) => a + b, 0);
      if (s > 0) { for (const b of Object.keys(entry)) entry[b] = entry[b] / s; }
    }
    void e;
  }
  for (const vi of found.details.errors.sumError.map((e) => e.vertex)) fixedVertices.add(vi);
  for (const vi of found.details.errors.zeroInfluence) {
    if (!fixed[String(vi)] || !Object.keys(fixed[String(vi)]).length) {
      let best = null; let bestD = Infinity;
      for (const seg of segments) {
        const d = distToSegment(mesh.positions[vi], seg.head, seg.tail);
        if (d < bestD) { bestD = d; best = seg.name; }
      }
      if (best) { fixed[String(vi)] = { [best]: 1 }; fixedVertices.add(vi); }
    }
  }
  const after = findWeightErrors(mesh, skeleton, fixed, opts);
  return {
    available: true, runsOn, status: 'ok',
    value: { weights: fixed, fixedVertices: fixedVertices.size,
      errorBefore: before.errorScore, errorAfter: after.value.errorScore,
      errorReducedPct: before.errorScore > 0
        ? round1((1 - after.value.errorScore / before.errorScore) * 100) : 100,
      badBefore: before.totalBad, badAfter: after.value.totalBad },
    details: { before, after: after.value, normalizeReport: normalized?.report || null,
      note: 'Sua that: cat influence ro sang xuong xa, gan xuong gan nhat cho dinh 0 influence, normalize lai tong = 1 (module 81).' },
  };
}

// ---------------------------------------------------------------------------
// 7. AI Deformation Analysis — phan tich bien dang khi chay clip/pose
// ---------------------------------------------------------------------------
const LIMB_BONE_HINTS = ['upperArm', 'lowerArm', 'forearm', 'upperLeg', 'lowerLeg', 'thigh', 'shin'];

export function analyzeDeformation(mesh, skeleton, weights, deformedPositions, opts = {}) {
  const runsOn = RUNS_ON.deform;
  const rest = mesh?.positions;
  if (!rest || !deformedPositions || rest.length !== deformedPositions.length || !skeleton?.bones?.length) {
    return { available: false, runsOn, status: 'unavailable', value: null,
      details: { reason: 'Can mesh.positions + deformedPositions cung so dinh + skeleton de do bien dang.' } };
  }
  const regions = [];
  for (const bone of skeleton.bones) {
    const lname = bone.name.toLowerCase();
    if (!LIMB_BONE_HINTS.some((h) => lname.includes(h.toLowerCase()))) continue;
    const head = bone.pos; const tail = boneTail(bone, skeleton);
    if (!isVec3(head) || !isVec3(tail)) continue;
    let stretch;
    try { stretch = measureLimbStretch(rest, deformedPositions, head, tail); }
    catch { continue; }
    const pct = stretch.stretchPct ?? 0;
    const severity = Math.abs(pct) < 5 ? 'ok' : Math.abs(pct) < 15 ? 'warn' : 'bad';
    regions.push({ region: bone.name, kind: 'stretch', stretchPct: round1(pct), severity,
      suggestion: severity === 'ok' ? null
        : severity === 'warn' ? 'Giam bien do keo gian hoac them corrective shape (module 85).'
        : 'Keo gian lon: kiem lai weight vung nay + them corrective shape, hoac giam goc clip.' });
  }
  // Xep the tich tai khop (can indices).
  let volume = null;
  if (Array.isArray(mesh.indices) && mesh.indices.length) {
    volume = [];
    for (const bone of skeleton.bones) {
      const lname = bone.name.toLowerCase();
      if (!lname.includes('elbow') && !lname.includes('knee')) continue;
      try {
        const r0 = measureJointVolume(rest, mesh.indices, bone.pos, 0.08);
        const r1 = measureJointVolume(deformedPositions, mesh.indices, bone.pos, 0.08);
        const v0 = r0.volume ?? r0.totalVolume ?? 0; const v1 = r1.volume ?? r1.totalVolume ?? 0;
        const lossPct = v0 > 0 ? ((v0 - v1) / v0) * 100 : 0;
        volume.push({ joint: bone.name, volumeLossPct: round1(lossPct),
          severity: lossPct < 10 ? 'ok' : lossPct < 25 ? 'warn' : 'bad' });
      } catch { /* bo qua khop khong do duoc */ }
    }
  }
  // Heatmap lech dinh toan mesh.
  let heat = null;
  try {
    heat = deformationHeatmap(rest, deformedPositions);
  } catch { heat = null; }
  const worstRegion = regions.length
    ? regions.reduce((a, b) => (Math.abs(b.stretchPct) > Math.abs(a.stretchPct) ? b : a)) : null;
  const badCount = regions.filter((r) => r.severity === 'bad').length
    + (volume || []).filter((v) => v.severity === 'bad').length;
  return {
    available: true, runsOn, status: badCount ? 'bad' : regions.some((r) => r.severity === 'warn') ? 'warn' : 'ok',
    value: { regions, volume, worstRegion: worstRegion?.region || null,
      worstStretchPct: worstRegion ? worstRegion.stretchPct : 0,
      maxDeviationM: heat ? round3((heat.maxDeviationMm ?? 0) / 1000) : null,
      meanDeviationM: heat ? round3((heat.meanDeviationMm ?? 0) / 1000) : null,
      badRegionCount: badCount },
    details: { note: 'Do that: keo gian doc truc chi (module 86), the tich vung khop (module 83), lech dinh (module 86).' },
  };
}

export function fixDeformation(mesh, skeleton, deformedPositions, opts = {}) {
  const runsOn = RUNS_ON.deform;
  const before = analyzeDeformation(mesh, skeleton, null, deformedPositions, opts);
  if (!before.available) return before;
  const maxStretchPct = opts.maxStretchPct ?? 5;
  let positions = clone(deformedPositions);
  const fixedRegions = [];
  for (const bone of skeleton.bones) {
    const lname = bone.name.toLowerCase();
    if (!LIMB_BONE_HINTS.some((h) => lname.includes(h.toLowerCase()))) continue;
    const region = before.value.regions.find((r) => r.region === bone.name);
    if (!region || Math.abs(region.stretchPct) <= maxStretchPct) continue;
    try {
      const r = applyStretchClamp(positions, mesh.positions, bone.pos, boneTail(bone, skeleton), maxStretchPct);
      const next = Array.isArray(r) ? r : r.positions;
      if (next) { positions = next; fixedRegions.push(bone.name); }
    } catch { /* giu nguyen vung nay */ }
  }
  const after = analyzeDeformation(mesh, skeleton, null, positions, opts);
  return {
    available: true, runsOn, status: 'ok',
    value: { positions, fixedRegions,
      worstBeforePct: before.value.worstStretchPct, worstAfterPct: after.value?.worstStretchPct ?? null,
      badBefore: before.value.badRegionCount, badAfter: after.value?.badRegionCount ?? null },
    details: { note: `Kep keo gian ve toi da ${maxStretchPct}% bang module 86 applyStretchClamp; vung nao khong sua duoc bang kep thi can corrective shape (module 85) — ham nay KHONG tu nhan la da sua het.` },
  };
}

// ---------------------------------------------------------------------------
// 8. AI Rig Error Detection — chay het bo kiem + sua tu dong cai sua duoc
// ---------------------------------------------------------------------------
export function detectRigErrors(rig, clip, opts = {}) {
  const runsOn = RUNS_ON.errorCheck;
  const skeleton = rig?.skeleton; const mesh = rig?.mesh; const weights = rig?.weights;
  if (!skeleton?.bones?.length) {
    return { available: false, runsOn, status: 'unavailable', value: null,
      details: { reason: 'Can rig.skeleton.bones de chay bo kiem loi.' } };
  }
  const errors = [];
  const push = (id, severity, source, message, fixable) =>
    errors.push({ id, severity, source, message, fixable: !!fixable });

  // (a) Hierarchy: parent thieu / vong lap (tu kiem, khong phu thuoc module).
  const names = new Set(skeleton.bones.map((b) => b.name));
  for (const b of skeleton.bones) {
    if (b.parent && !names.has(b.parent)) push(`hierarchy:${b.name}`, 'error', 'hierarchy', `Xuong ${b.name} co parent ${b.parent} khong ton tai.`, false);
  }
  const seenPath = new Set();
  const hasCycle = (start) => {
    const path = new Set(); let cur = start;
    while (cur) {
      if (path.has(cur)) return true;
      path.add(cur);
      const b = skeleton.bones.find((x) => x.name === cur);
      cur = b?.parent || null;
    }
    return false;
  };
  for (const b of skeleton.bones) {
    if (!seenPath.has(b.name) && hasCycle(b.name)) { push('hierarchy:cycle', 'error', 'hierarchy', `Vong parent xuat phat tu ${b.name}.`, false); break; }
    seenPath.add(b.name);
  }

  // (b) Bo kiem 90/91 (can mesh/poses/clip — cai nao thieu thi check do skip).
  let checks91 = [];
  try {
    const r91 = runAllErrorChecks(rig, clip || rig?.clip || null, opts);
    checks91 = r91?.checks || (Array.isArray(r91) ? r91 : []);
    for (const c of checks91) {
      if (c.skipped) continue;
      const sev = c.severity === 'fail' ? 'error' : c.severity === 'warn' ? 'warn' : 'info';
      if (sev !== 'info') {
        push(`91:${c.id}`, sev, 'module-91', `${c.name || c.id}: ${c.details?.note || c.message || ''} (value ${c.value ?? '?'} ${c.unit || ''})`,
          ['boneInfluence', 'weightLeakage', 'unexpectedRotation'].includes(c.id));
      }
    }
  } catch (e) { push('91:run', 'warn', 'module-91', `Khong chay duoc bo kiem 91: ${e.message}`, false); }

  // (c) Huong xuong + doi xung (module 95).
  try {
    const dir = checkBoneDirections(skeleton, opts);
    const mis = dir?.details?.misaligned || dir?.after?.misaligned || [];
    if (mis.length) push('95:direction', 'warn', 'module-95', `${mis.length} xuong lech huong > ${opts.toleranceDeg ?? 1}°: ${mis.join(', ')}`, true);
  } catch (e) { push('95:direction', 'warn', 'module-95', `Khong kiem duoc huong xuong: ${e.message}`, false); }
  try {
    const sym = checkMirrorSymmetry(skeleton, opts);
    const status = sym?.status;
    if (status === 'fail') push('95:symmetry', 'warn', 'module-95', 'Skeleton lech doi xung trai/phai vuot nguong.', false);
  } catch { /* bo qua */ }

  // (d) Weight audit (module 96) neu co weights + mesh.
  if (weights && mesh?.positions) {
    try {
      const audit = auditBind(mesh, skeleton, weights, opts);
      const unbound = Array.isArray(audit.unboundVertices)
        ? audit.unboundVertices.length : (audit.unboundCount || 0);
      if (unbound > 0) push('96:unbound', 'warn', 'module-96', `${unbound} dinh chua gan xuong nao.`, true);
    } catch { /* bo qua */ }
  }
  const errorCount = errors.filter((e) => e.severity === 'error').length;
  const warnCount = errors.filter((e) => e.severity === 'warn').length;
  return {
    available: true, runsOn, status: errorCount ? 'bad' : warnCount ? 'warn' : 'ok',
    value: { totalErrors: errors.length, errorCount, warnCount,
      fixableCount: errors.filter((e) => e.fixable).length },
    details: { errors, checks91Count: checks91.length,
      note: 'Cac check can du lieu (poses/clip) ma rig khong co se skip — khong tu nhan la pass.' },
  };
}

export function fixRigErrors(rig, clip, detection, opts = {}) {
  const runsOn = RUNS_ON.errorCheck;
  const det = detection || detectRigErrors(rig, clip, opts);
  if (!det.available) return det;
  const skeleton = clone(rig.skeleton);
  let weights = rig.weights ? clone(rig.weights) : undefined;
  let clipOut = clip ? clone(clip) : undefined;
  const fixed = []; const unfixed = [];
  // Sua huong xuong (module 95).
  try {
    const dirFixed = fixBoneDirections(skeleton, opts);
    const misBefore = det.details.errors.find((e) => e.id === '95:direction');
    if (misBefore && dirFixed?.details?.fixed?.length) fixed.push({ id: '95:direction', method: 'fixBoneDirections', fixedBones: dirFixed.details.fixed });
  } catch (e) { unfixed.push({ id: '95:direction', reason: e.message }); }
  // Sua weight/clip (module 91) — chi khi co du lieu.
  try {
    const boneNames = skeleton.bones.map((b) => b.name);
    const bonePositions = {};
    for (const b of skeleton.bones) bonePositions[b.name] = b.pos;
    // fixAllFixable can danh sach check goc tu runAllErrorChecks.
    const r91 = runAllErrorChecks(rig, clip || rig?.clip || null, opts);
    const fr = fixAllFixable(r91.checks || r91, {
      weights, clip: clipOut, boneNames, bonePositions,
      vertexPositions: rig.mesh?.positions, maxInfluences: opts.maxInfluences ?? 4,
    });
    if (fr.weights) weights = fr.weights;
    if (fr.clip) clipOut = fr.clip;
    for (const f of fr.fixed || []) fixed.push({ id: `91:${f.id}`, method: f.method, before: f.before, after: f.after });
    for (const u of fr.unfixed || []) unfixed.push({ id: `91:${u.id}`, reason: u.reason });
  } catch (e) { unfixed.push({ id: '91:fix', reason: e.message }); }
  return {
    available: true, runsOn, status: 'ok',
    value: { skeleton, weights, clip: clipOut, fixedCount: fixed.length, unfixedCount: unfixed.length,
      fixed, unfixed },
    details: { detectedBefore: det.value, note: 'Chi sua duoc: huong xuong (95) + weight/clip (91). Loi hierarchy/parent thieu phai sua tay — ham tra unfixed ro rang.' },
  };
}

// ---------------------------------------------------------------------------
// 9. AI IK/FK Setup Recommendation — goi y chuoi IK, pole, blend
// ---------------------------------------------------------------------------
const IK_CHAIN_PATTERNS = [
  { name: 'arm_L', roots: ['shoulder_L', 'upperArm_L'], mids: ['lowerArm_L', 'forearm_L', 'elbow_L'], ends: ['hand_L', 'wrist_L'], kind: 'arm', defaultBlend: 0.5 },
  { name: 'arm_R', roots: ['shoulder_R', 'upperArm_R'], mids: ['lowerArm_R', 'forearm_R', 'elbow_R'], ends: ['hand_R', 'wrist_R'], kind: 'arm', defaultBlend: 0.5 },
  { name: 'leg_L', roots: ['upperLeg_L', 'thigh_L', 'hip_L'], mids: ['lowerLeg_L', 'shin_L', 'knee_L'], ends: ['foot_L', 'ankle_L'], kind: 'leg', defaultBlend: 0.7 },
  { name: 'leg_R', roots: ['upperLeg_R', 'thigh_R', 'hip_R'], mids: ['lowerLeg_R', 'shin_R', 'knee_R'], ends: ['foot_R', 'ankle_R'], kind: 'leg', defaultBlend: 0.7 },
];

export function recommendIkFk(analysis, skeleton, clip, opts = {}) {
  const runsOn = RUNS_ON.ikfk;
  if (!skeleton?.bones?.length) {
    return { available: false, runsOn, status: 'unavailable', value: null,
      details: { reason: 'Can skeleton.bones de goi y chuoi IK/FK.' } };
  }
  const map = boneMap(skeleton);
  const normClip = clip ? normalizeClip(clip) : null;
  const chains = [];
  for (const pat of IK_CHAIN_PATTERNS) {
    const root = pat.roots.map((n) => map.get(n)).find(Boolean);
    const mid = pat.mids.map((n) => map.get(n)).find(Boolean);
    const end = pat.ends.map((n) => map.get(n)).find(Boolean);
    if (!root || !mid || !end) continue;
    const limbLen = dist(root.pos, end.pos);
    const poleDist = clamp(0.3 * limbLen, 0.05, 0.6);
    let pole;
    try { pole = derivePolePos(root.pos, mid.pos, end.pos, poleDist); }
    catch { pole = add(mid.pos, [0, 0, poleDist]); }
    // Blend: chan co clip bien do lon thi uu tien IK cao hon.
    let blend = pat.defaultBlend;
    if (normClip && pat.kind === 'leg') {
      const amp = Math.max(0, ...pat.ends.map((n) => normClip.bones[n]?.maxAmpDeg || 0),
        ...pat.mids.map((n) => normClip.bones[n]?.maxAmpDeg || 0));
      if (amp > 60) blend = 0.85;
      else if (amp > 30) blend = 0.8;
    }
    chains.push({ name: pat.name, kind: pat.kind,
      root: root.name, mid: mid.name, end: end.name,
      rootPos: [...root.pos], midPos: [...mid.pos], endPos: [...end.pos],
      pole: pole.map((v) => round3(v)), poleDistanceM: round3(poleDist),
      blend: round3(blend), limbLengthM: round3(limbLen) });
  }
  if (!chains.length) {
    return { available: false, runsOn, status: 'unavailable', value: null,
      details: { reason: 'Khong tim duoc chuoi tay/chan day du (can shoulder/elbow/wrist hoac hip/knee/ankle).' } };
  }
  return {
    available: true, runsOn, status: 'ok',
    value: { chains, chainCount: chains.length,
      form: analysis?.value?.form || analysis?.form || null },
    details: { note: 'Pole = huong gập khuyu/goi (module 68 derivePolePos); blend mac dinh tay 0.5 / chan 0.7, tang khi clip bien do lon.' },
  };
}

export function applyIkFkRecommendation(recommendation) {
  const runsOn = RUNS_ON.ikfk;
  const chains = recommendation?.value?.chains;
  if (!Array.isArray(chains) || !chains.length) {
    return { available: false, runsOn, status: 'unavailable', value: null,
      details: { reason: 'Can ket qua recommendIkFk() de ap dung.' } };
  }
  const specs = chains.map((c) => ({ name: c.name, rootPos: c.rootPos, pole: c.pole, blend: c.blend }));
  let state;
  try { state = createIkState(specs); }
  catch (e) {
    return { available: false, runsOn, status: 'error', value: null, details: { reason: e.message } };
  }
  // Kiem lai: moi chuoi phai co target + pole trong state.
  const applied = specs.filter((s) => state.targets?.[s.name] && state.targets[s.name].polePos);
  return {
    available: true, runsOn, status: applied.length === specs.length ? 'ok' : 'partial',
    value: { ikState: state, chains: specs, appliedCount: applied.length, expectedCount: specs.length },
    details: { note: 'Ap dung that qua module 68 createIkState (target + polePos moi chuoi).' },
  };
}

// ---------------------------------------------------------------------------
// 10. AI Retarget Mapping — goi y cap map + ap dung + do sai so
// ---------------------------------------------------------------------------
function nameTokens(name) {
  let n = name;
  try { n = normalizeBoneName(name) || name; } catch { /* giu nguyen */ }
  return String(n).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean);
}
function diceTokens(a, b) {
  const A = new Set(nameTokens(a)); const B = new Set(nameTokens(b));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter += 1;
  let score = (2 * inter) / (A.size + B.size);
  // Ten kieu Mixamo co prefix ('mixamorig:Hips' -> 'mixamorighips'):
  // neu ten chuan hoa nay chua ten kia thi van la cung xuong.
  try {
    const na = String(normalizeBoneName(a) || a).toLowerCase();
    const nb = String(normalizeBoneName(b) || b).toLowerCase();
    const short = na.length <= nb.length ? na : nb;
    const long = na.length <= nb.length ? nb : na;
    if (short.length >= 3 && long.includes(short)) score = Math.max(score, 0.85);
  } catch { /* bo qua */ }
  return score;
}

export function suggestRetargetMap(sourceSkeleton, targetSkeleton, opts = {}) {
  const runsOn = RUNS_ON.retarget;
  if (!sourceSkeleton?.bones?.length || !targetSkeleton?.bones?.length) {
    return { available: false, runsOn, status: 'unavailable', value: null,
      details: { reason: 'Can ca 2 skeleton (nguon + dich) de goi y map retarget.' } };
  }
  const threshold = opts.threshold ?? 0.5;
  const pairs = []; const unmatchedSource = []; const unmatchedTarget = new Set(targetSkeleton.bones.map((b) => b.name));
  for (const src of sourceSkeleton.bones) {
    let best = null; let bestScore = -1; let bestRatio = 1;
    for (const dst of targetSkeleton.bones) {
      let nameScore = diceTokens(src.name, dst.name);
      try {
        if (normalizeBoneName(src.name) && normalizeBoneName(src.name) === normalizeBoneName(dst.name)) nameScore = 1;
      } catch { /* bo qua */ }
      const ratio = (src.lengthM || 0.1) > 0 && (dst.lengthM || 0.1) > 0
        ? (dst.lengthM || 0.1) / (src.lengthM || 0.1) : 1;
      const lengthScore = 1 - Math.min(1, Math.abs(Math.log(ratio)) / Math.log(2));
      const score = 0.6 * nameScore + 0.4 * lengthScore;
      if (score > bestScore) { bestScore = score; best = dst; bestRatio = ratio; }
    }
    if (best && bestScore >= threshold) {
      pairs.push({ source: src.name, target: best.name, score: round3(bestScore),
        lengthRatio: round3(bestRatio), sourceLengthM: src.lengthM, targetLengthM: best.lengthM });
      unmatchedTarget.delete(best.name);
    } else {
      unmatchedSource.push(src.name);
    }
  }
  const meanScore = pairs.length ? pairs.reduce((s, p) => s + p.score, 0) / pairs.length : 0;
  return {
    available: true, runsOn, status: 'ok',
    value: { pairs, pairCount: pairs.length,
      sourceCount: sourceSkeleton.bones.length, targetCount: targetSkeleton.bones.length,
      coveragePct: round1((pairs.length / sourceSkeleton.bones.length) * 100),
      meanScore: round3(meanScore), unmatchedSource, unmatchedTarget: [...unmatchedTarget] },
    details: { note: 'Diem = 0.6*khop ten (dice token + canonical module 19) + 0.4*gan ti le xuong (trong 2x). Nguong mac dinh 0.5.' },
  };
}

export function applyRetargetMap(mapping, clip, opts = {}) {
  const runsOn = RUNS_ON.retarget;
  const pairs = mapping?.value?.pairs;
  if (!Array.isArray(pairs) || !pairs.length || !clip) {
    return { available: false, runsOn, status: 'unavailable', value: null,
      details: { reason: 'Can ket qua suggestRetargetMap() + clip de ap dung map.' } };
  }
  const norm = normalizeClip(clip);
  const map = new Map(pairs.map((p) => [p.source, p]));
  const newTracks = {}; const droppedTracks = []; let droppedKeys = 0;
  for (const [bone, data] of Object.entries(norm.bones)) {
    const pair = map.get(bone);
    if (!pair) { droppedTracks.push(bone); droppedKeys += data.keyCount; continue; }
    // Xoay giu nguyen; chi ghi ti le dai de bu sau (khong bia goc).
    newTracks[pair.target] = data.keys.map((r) => [...r]);
  }
  const mapped = pairs.filter((p) => norm.bones[p.source]);
  const meanLengthError = mapped.length
    ? mapped.reduce((s, p) => s + Math.abs(1 - p.lengthRatio), 0) / mapped.length : null;
  const retargetedClip = { name: `${clip.name || 'clip'}-retargeted`, fps: clip.fps || 30,
    frames: null, tracks: {} };
  // Xay lai frames tu tracks (moi key = 1 frame, giu thu tu).
  const maxKeys = Math.max(0, ...Object.values(newTracks).map((k) => k.length));
  const frames = [];
  for (let i = 0; i < maxKeys; i++) {
    const fr = {};
    for (const [bone, keys] of Object.entries(newTracks)) if (keys[i]) fr[bone] = keys[i];
    frames.push(fr);
  }
  retargetedClip.frames = frames;
  retargetedClip.tracks = Object.fromEntries(Object.entries(newTracks).map(([b, keys]) => [b, keys.map((rot, i) => ({ t: i, rot }))]));
  return {
    available: true, runsOn, status: 'ok',
    value: { clip: retargetedClip, mappedPairs: mapped.length,
      droppedTracks, droppedKeys, meanLengthRatioError: meanLengthError !== null ? round3(meanLengthError) : null,
      retargetedBoneCount: Object.keys(newTracks).length },
    details: { note: 'Ap dung = doi ten track theo map; sai so = do lech ti le dai trung binh tren cac cap da map + so track/key roi.' },
  };
}

// ---------------------------------------------------------------------------
// 11. AI Animation Compatibility — clip co hop rig khong
// ---------------------------------------------------------------------------
export function checkAnimationCompatibility(clip, skeleton, opts = {}) {
  const runsOn = RUNS_ON.compat;
  if (!clip) {
    return { available: false, runsOn, status: 'unavailable', value: null,
      details: { reason: 'Can clip de kiem tuong thich.' } };
  }
  if (!skeleton?.bones?.length) {
    return { available: false, runsOn, status: 'unavailable', value: null,
      details: { reason: 'Can skeleton.bones de so khop clip.' } };
  }
  const norm = normalizeClip(clip);
  const rigNames = new Set(skeleton.bones.map((b) => b.name));
  const clipNames = Object.keys(norm.bones);
  const missingInRig = clipNames.filter((n) => !rigNames.has(n));
  const rigWithoutTrack = skeleton.bones.map((b) => b.name).filter((n) => !norm.bones[n]);
  const issues = [];
  for (const n of missingInRig) {
    issues.push({ kind: 'missing-bone', bone: n, severity: 'warn',
      message: `Clip co track ${n} nhung rig khong co xuong nay — track se bi bo khi retarget.`,
      suggestion: 'Them xuong nay vao rig, hoac map no sang xuong tuong duong (tinh nang 10).' });
  }
  // Bien do vuot gioi han sinh ly (module 90).
  let overLimit = 0;
  for (const [bone, data] of Object.entries(norm.bones)) {
    const role = roleOfBone(bone);
    const limit = role ? PHYSIOLOGICAL_LIMITS_90[role] : null;
    const maxAllowed = limit ? Math.max(Math.abs(limit.minDeg), Math.abs(limit.maxDeg)) : 180;
    if (data.maxAmpDeg > maxAllowed) {
      overLimit += 1;
      issues.push({ kind: 'over-limit', bone, severity: 'error',
        message: `${bone} xoay toi ${data.maxAmpDeg}° vuot gioi han ${role || 'chung'} ${maxAllowed}°.`,
        suggestion: `Clamp goc ${bone} ve ${maxAllowed}° hoac kiem lai clip (co the sai truc).` });
    }
  }
  const matched = clipNames.filter((n) => rigNames.has(n)).length;
  const coverage = clipNames.length ? matched / clipNames.length : 0;
  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warnCount = issues.filter((i) => i.severity === 'warn').length;
  // % tuong thich: tru theo muc do — thieu xuong tru theo ti le bao phu,
  // vuot gioi han tru nang (15 diem/xuong). Xuong rig khong co track la
  // binh thuong (clip chi animate 1 phan rig) — KHONG tru diem.
  let score = 100 * coverage;
  score -= overLimit * 15;
  score = clamp(Math.round(score), 0, 100);
  return {
    available: true, runsOn, status: errorCount ? 'bad' : warnCount ? 'warn' : 'ok',
    value: { compatibilityPct: score, clipBones: clipNames.length, matchedBones: matched,
      missingInRig, rigWithoutTrack, overLimitCount: overLimit, totalKeys: norm.totalKeys },
    details: { issues, note: 'Gioi han sinh ly lay tu module 90 PHYSIOLOGICAL_LIMITS_90; xuong khong biet role gioi han mac dinh 180°.' },
  };
}

// ---------------------------------------------------------------------------
// 12. AI Rig Optimization — goi y toi uu + ap dung tung goi y + do truoc/sau
// ---------------------------------------------------------------------------
export function suggestRigOptimizations(rig, clip, opts = {}) {
  const runsOn = RUNS_ON.optimize;
  const skeleton = rig?.skeleton; const weights = rig?.weights; const mesh = rig?.mesh;
  if (!skeleton?.bones?.length) {
    return { available: false, runsOn, status: 'unavailable', value: null,
      details: { reason: 'Can rig.skeleton.bones de goi y toi uu.' } };
  }
  const normClip = clip ? normalizeClip(clip) : (rig?.clip ? normalizeClip(rig.clip) : null);
  const suggestions = [];
  const sizeBefore = byteSizeOf(rig);

  // (a) Xuong thua: khong weight, khong track clip.
  if (weights) {
    const used = new Set();
    for (const entry of Object.values(weights)) for (const b of Object.keys(entry)) used.add(b);
    const unused = skeleton.bones.map((b) => b.name)
      .filter((n) => !used.has(n) && !(normClip && normClip.bones[n]));
    if (unused.length) {
      suggestions.push({ id: 'remove-unused-bones', kind: 'bones', bones: unused,
        estimate: `Bo ${unused.length} xuong khong dung (khong weight, khong track).`,
        savingBones: unused.length, savingBytes: null });
    }
  }
  // (b) Gop influence: dinh co >4 influence.
  if (weights) {
    let overCount = 0;
    for (const entry of Object.values(weights)) if (Object.keys(entry).length > 4) overCount += 1;
    if (overCount) {
      suggestions.push({ id: 'merge-influences', kind: 'weights', vertices: overCount,
        estimate: `Gop ${overCount} dinh co >4 influence ve toi da 4.`, savingBones: 0, savingBytes: null });
    }
  }
  // (c) Giam keyframe: key ma goc thay doi < nguong so voi 2 key ke.
  if (normClip) {
    const tol = opts.keyToleranceDeg ?? 0.5;
    let removable = 0; let total = 0;
    for (const data of Object.values(normClip.bones)) {
      const keys = data.keys; total += keys.length;
      for (let i = 1; i < keys.length - 1; i++) {
        const prev = keys[i - 1]; const cur = keys[i]; const next = keys[i + 1];
        const dPrev = Math.max(...cur.map((v, k) => Math.abs(v - prev[k])));
        const dNext = Math.max(...cur.map((v, k) => Math.abs(v - next[k])));
        if (dPrev < tol && dNext < tol) removable += 1;
      }
    }
    if (removable) {
      suggestions.push({ id: 'reduce-keyframes', kind: 'keyframes', keys: removable, totalKeys: total,
        estimate: `Bo ${removable}/${total} keyframe gan nhu khong doi (< ${tol}°).`,
        savingBones: 0, savingBytes: null });
    }
  }
  return {
    available: true, runsOn, status: 'ok',
    value: { suggestions, suggestionCount: suggestions.length,
      boneCountBefore: skeleton.bones.length, bytesBefore: sizeBefore,
      keyCountBefore: normClip ? normClip.totalKeys : null },
    details: { note: 'Chi goi y nhung gi do duoc that: xuong thua (weight+track), influence thua, keyframe gan nhu khong doi. Khong goi y mo.' },
  };
}

export function applyOptimization(rig, clip, suggestionId, opts = {}) {
  const runsOn = RUNS_ON.optimize;
  const sugg = suggestRigOptimizations(rig, clip, opts);
  if (!sugg.available) return sugg;
  const target = sugg.value.suggestions.find((s) => s.id === suggestionId);
  if (!target) {
    return { available: false, runsOn, status: 'unavailable', value: null,
      details: { reason: `Khong co goi y ${suggestionId} trong danh sach hien tai.`, availableIds: sugg.value.suggestions.map((s) => s.id) } };
  }
  const before = { bytes: sugg.value.bytesBefore, bones: sugg.value.boneCountBefore, keys: sugg.value.keyCountBefore };
  const nextRig = clone(rig);
  let applied = {};
  if (target.id === 'remove-unused-bones') {
    const drop = new Set(target.bones);
    nextRig.skeleton = { ...nextRig.skeleton, bones: nextRig.skeleton.bones.filter((b) => !drop.has(b.name)) };
    if (nextRig.weights) {
      for (const entry of Object.values(nextRig.weights)) for (const b of drop) delete entry[b];
    }
    applied = { removedBones: target.bones.length };
  } else if (target.id === 'merge-influences') {
    let mergedVertices = 0;
    for (const entry of Object.values(nextRig.weights || {})) {
      const names = Object.keys(entry);
      if (names.length > 4) {
        const top = names.sort((a, b) => entry[b] - entry[a]).slice(0, 4);
        const kept = {}; let s = 0;
        for (const b of top) { kept[b] = entry[b]; s += entry[b]; }
        if (s > 0) for (const b of top) kept[b] = kept[b] / s;
        for (const b of names) delete entry[b];
        Object.assign(entry, kept);
        mergedVertices += 1;
      }
    }
    applied = { mergedVertices };
  } else if (target.id === 'reduce-keyframes') {
    const tol = opts.keyToleranceDeg ?? 0.5;
    const norm = normalizeClip(clip || rig?.clip);
    let removed = 0; const newTracks = {};
    for (const [bone, data] of Object.entries(norm.bones)) {
      const keys = data.keys; const kept = [keys[0]];
      for (let i = 1; i < keys.length - 1; i++) {
        const prev = keys[i - 1]; const cur = keys[i]; const next = keys[i + 1];
        const dPrev = Math.max(...cur.map((v, k) => Math.abs(v - prev[k])));
        const dNext = Math.max(...cur.map((v, k) => Math.abs(v - next[k])));
        if (dPrev < tol && dNext < tol) { removed += 1; continue; }
        kept.push(cur);
      }
      if (keys.length > 1) kept.push(keys[keys.length - 1]);
      newTracks[bone] = kept;
    }
    const frames = [];
    const maxKeys = Math.max(0, ...Object.values(newTracks).map((k) => k.length));
    for (let i = 0; i < maxKeys; i++) {
      const fr = {};
      for (const [bone, keys] of Object.entries(newTracks)) if (keys[i]) fr[bone] = keys[i];
      frames.push(fr);
    }
    nextRig.clip = { ...(clip || rig?.clip || {}), frames, tracks: Object.fromEntries(
      Object.entries(newTracks).map(([b, keys]) => [b, keys.map((rot, i) => ({ t: i, rot }))])),
    };
    applied = { removedKeys: removed };
  }
  const after = { bytes: byteSizeOf(nextRig),
    bones: nextRig.skeleton?.bones?.length ?? before.bones,
    keys: nextRig.clip ? normalizeClip(nextRig.clip).totalKeys : before.keys };
  return {
    available: true, runsOn, status: 'ok',
    value: { rig: nextRig, suggestionId, applied,
      before, after,
      bytesSaved: before.bytes - after.bytes,
      bonesRemoved: before.bones - after.bones,
      keysRemoved: (before.keys ?? 0) - (after.keys ?? 0) },
    details: { note: 'Do that truoc/sau: byte JSON cua rig, so xuong, so keyframe.' },
  };
}

// ---------------------------------------------------------------------------
// Chay het 12 tinh nang tuan tu + bang tong ket
// ---------------------------------------------------------------------------
export function runAllAiAssistant(rig, mesh, clip, opts = {}) {
  const t0 = Date.now();
  const skeleton = rig?.skeleton;
  const weights = rig?.weights;
  const m = mesh || rig?.mesh || null;
  const c = clip || rig?.clip || null;
  const rows = [];
  const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
  const run = (id, key, name, fn) => {
    let r;
    try { r = fn(); } catch (e) {
      r = { available: false, runsOn: '', status: 'error', value: null, details: { reason: e.message } };
    }
    const row = { id, key, name, available: !!r.available, runsOn: r.runsOn || '',
      status: r.status || (r.available ? 'ok' : 'unavailable'), value: r.value ?? null, details: r.details ?? {} };
    rows.push(row);
    if (onProgress) onProgress(rows.length, 12, row);
    return r;
  };
  const analysis = run(1, 'character', 'AI Character Analysis', () => analyzeCharacter(m));
  const joints = run(2, 'joints', 'AI Joint Detection', () => detectJoints(m, opts));
  const skelRec = run(3, 'skeleton', 'AI Skeleton Recommendation', () => recommendSkeleton(analysis));
  const appliedSkel = skelRec.available ? applySkeletonRecommendation(skelRec, { heightM: analysis.value?.heightM }) : null;
  const placement = run(4, 'placement', 'AI Bone Placement', () =>
    suggestBonePlacement(m, skeleton || appliedSkel?.value?.skeleton, opts));
  const pred = run(5, 'weightPredict', 'AI Weight Prediction', () => predictWeights(m, skeleton || appliedSkel?.value?.skeleton, opts));
  const corr = run(6, 'weightCorrect', 'AI Weight Correction', () =>
    (weights && m && skeleton ? correctWeights(m, skeleton, weights, opts)
      : { available: false, runsOn: RUNS_ON.weightFix, status: 'unavailable', value: null,
        details: { reason: 'Can mesh + skeleton + weights de sua weight.' } }));
  const deform = run(7, 'deform', 'AI Deformation Analysis', () => {
    const def = opts.deformedPositions || rig?.deformedPositions || null;
    return def ? analyzeDeformation(m, skeleton || appliedSkel?.value?.skeleton, weights, def, opts)
      : { available: false, runsOn: RUNS_ON.deform, status: 'unavailable', value: null,
        details: { reason: 'Can deformedPositions (pose bien dang) de do bien dang.' } };
  });
  const errs = run(8, 'errors', 'AI Rig Error Detection', () => detectRigErrors(rig || {}, c, opts));
  const ikfk = run(9, 'ikfk', 'AI IK/FK Setup Recommendation', () => recommendIkFk(analysis, skeleton || appliedSkel?.value?.skeleton, c, opts));
  const retarget = run(10, 'retarget', 'AI Retarget Mapping', () => {
    const src = opts.sourceSkeleton || skeleton;
    const dst = opts.targetSkeleton || null;
    return dst ? suggestRetargetMap(src, dst, opts)
      : { available: false, runsOn: RUNS_ON.retarget, status: 'unavailable', value: null,
        details: { reason: 'Can opts.targetSkeleton (rig dich) de goi y map retarget.' } };
  });
  const compat = run(11, 'compat', 'AI Animation Compatibility', () =>
    (c ? checkAnimationCompatibility(c, skeleton || appliedSkel?.value?.skeleton, opts)
      : { available: false, runsOn: RUNS_ON.compat, status: 'unavailable', value: null,
        details: { reason: 'Can clip de kiem tuong thich.' } }));
  const opt = run(12, 'optimize', 'AI Rig Optimization', () => suggestRigOptimizations(rig || {}, c, opts));
  void joints; void placement; void pred; void corr; void deform; void errs; void ikfk; void retarget; void compat; void opt;
  const summary = {
    total: 12,
    ok: rows.filter((r) => r.available && (r.status === 'ok' || r.status === 'partial')).length,
    unavailable: rows.filter((r) => !r.available).length,
    error: rows.filter((r) => r.status === 'error').length,
    durationMs: Date.now() - t0,
  };
  return { rows, summary, honestNote: HONEST_AI_NOTE };
}
