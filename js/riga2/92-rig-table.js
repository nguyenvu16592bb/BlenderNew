// 92-rig-table.js — RIGA 2.4 "Rig Table" (cửa sổ riêng, vượt 2.060 mục)
// Cửa sổ 7 bảng logic thuần (không DOM, không three, không import three,
// không side-effect top-level, không mutate input): mỗi hàm trả object
// thuần có trạng thái + số đo để integrator vẽ bảng / nối nút/tab sau.
//   1. Facial Rig        — module 32 (biểu cảm + tay) + 56 (đo) + 58 (clip)
//   2. Secondary Rig     — module 36 (tóc/vải/lò xo) + 50 (playback) + 35 (vũ khí)
//   3. Rig Automation    — module 07/08 (auto-rig) + 10/68/78 (IK/FK snap)
//                          + 88 (mirror) + 81 (weight normalize) + 20/42/90-91
//   4. Rig Validation    — module 20/42 + 10.3 (90-91)
//   5. Animation Testing — 12 clip: module 13/14 (9 clip body) + 58 (3 clip mặt)
//                          + kiểm 20/42
//   6. Bake & Optimization — module 18/43 (bake pose) + 68 (bake IK->FK)
//                          + 39/43 (giảm key) + 61 (đo byte project)
//   7. GLB Export        — module 21 (quat + kiểm header) + 39 (ước tính)
//                          + 61 (parse lại / đếm nội dung GLB thật)
// GIỚI HẠN THẬT:
// - "Phát clip" ở bảng 5 chỉ lấy mẫu pose tại thời điểm t (samplePoseAt,
//   module 43) — không render, không phát âm thanh; render thật do
//   integrator / trình duyệt làm.
// - GLB ở bảng 7 là GLB tối thiểu viết tay (không three, không
//   GLTFExporter): 1 mesh tam giác + skin + animation rotation; đủ để
//   parseGlb / countGlbContents / verifyExportedGlbRoundTrip (module 61)
//   và validateExportedGlb (module 21) kiểm lại. Chưa kiểm bằng
//   GLTFLoader thật của three — integrator kiểm ở trình duyệt sau.
// - Foot slide của clip Walk/Run procedural tại chỗ là trượt thật theo
//   đo của module 42 (Walk 1,22 m) nên chỉ trừ điểm quality, KHÔNG tính
//   fail ở testClip — fail chỉ khi validateClip (module 20) fail hoặc
//   có joint flip (module 42).
// - runAllErrorChecks (module 91) bỏ qua (skipped) kiểm tra nào thiếu
//   dữ liệu đầu vào; điểm tổng chỉ tính trên kiểm tra chạy được.

import {
  FACIAL_EXPRESSIONS, listFacialExpressions, facialExpressionWeights,
  applyFacialWeights, listHandPoses, HAND_POSES, FINGERS,
} from './32-facial-hand.js';
import { measureExpression, scoreExpression, classifyExpression, FACIAL_REGIONS } from './56-facial-measure.js';
import {
  EXPRESSION_WEIGHTS, listExpressionClips, buildExpressionClip,
} from './58-facial-expr.js';
import {
  HAIR_PRESETS, listHairPresets, buildHairRig,
  CLOTH_KINDS, listClothKinds, buildClothRig,
  simulateSecondaryMotion, measurePhaseLag,
} from './36-secondary-motion.js';
import {
  measureAmplitude, bakeSecondaryPlayback,
} from './50-secondary-playback.js';
import { listWeapons, buildWeaponRig } from './35-weapon-prop.js';
import { autoRig } from './08-autorig-place.js';
import {
  normalizeChainSpec, bakeFkToIk, bakeIkToFk,
} from './68-ikfk-global.js';
import { snapFkToIkMeasured, snapIkToFkMeasured } from './78-ikfk-match.js';
import { mirrorPose, detectMirrorPairs } from './88-auto-mirror.js';
import { normalizeWeightsMeasured } from './81-weight-edit.js';
import { validateClip, validateProfileRig } from './20-validate-deform.js';
import {
  motionQualityScore, detectFootSliding, detectJointFlip,
  validateAnimationExtended, detectRootDrift,
} from './42-retarget-quality.js';
import { runAllErrorChecks, fixAllFixable } from './91-error-fixes.js';
import { CLIPS as CLIPS_13 } from './13-clip-idle-walk-run.js';
import { CLIPS as CLIPS_14 } from './14-clip-attack.js';
import { samplePoseAt } from './43-timeline-editor.js';
import { bakeClip } from './18-smoothing-secondary.js';
import { reduceKeyframesExport, estimateFileSize } from './39-export-pipeline.js';
import {
  serializeProject, parseGlb, countGlbContents, verifyExportedGlbRoundTrip,
} from './61-export-verify.js';
import { eulerDegToQuat, validateExportedGlb } from './21-export-glb.js';

// ===========================================================================
// 0. Khung cửa sổ + tiện ích chung
// ===========================================================================
export const RIG_TABLE_VERSION = '2.4';
export const RIG_TABLE_ID = 'rig-table';

export const RIG_TABLE_PANELS = Object.freeze([
  { id: 'facial', title: 'Facial Rig', modules: ['32', '56', '58'],
    description: 'Biểu cảm mặt + đo bằng số; tay tách riêng thành mục Hand.' },
  { id: 'secondary', title: 'Secondary Rig', modules: ['36', '50', '35'],
    description: 'Tóc / vải / đuôi / phụ kiện + vũ khí; bật-tắt, độ nảy/trễ, đo rung.' },
  { id: 'automation', title: 'Rig Automation', modules: ['07', '08', '10', '68', '78', '88', '81', '20', '42', '90', '91'],
    description: 'Auto-rig, IK/FK snap, mirror, weight normalize, validate — chạy từng bước có %.' },
  { id: 'validation', title: 'Rig Validation', modules: ['20', '42', '90', '91'],
    description: 'Bảng kiểm 1 bấm: profile, clip, animation mở rộng, 12 kiểm tra lỗi 10.3.' },
  { id: 'animation-testing', title: 'Animation Testing', modules: ['13', '14', '58', '20', '42', '43'],
    description: 'Kiểm 12 clip (9 body + 3 mặt): phát mẫu, góc khớp, trượt chân, biến dạng.' },
  { id: 'bake-optimize', title: 'Bake & Optimization', modules: ['18', '43', '68', '39', '61'],
    description: 'Bake pose/clip, bake IK thành FK, giảm keyframe, tối ưu byte project.' },
  { id: 'glb-export', title: 'GLB Export', modules: ['21', '39', '61'],
    description: 'Chọn clip/rig, xem trước số xương/clip/byte, export GLB thật + parse lại.' },
]);

export function describeRigTableWindow() {
  return {
    id: RIG_TABLE_ID, title: 'Rig Table', version: RIG_TABLE_VERSION,
    panelCount: RIG_TABLE_PANELS.length,
    panels: RIG_TABLE_PANELS.map((p) => ({ ...p, modules: [...p.modules] })),
    note: 'Logic thuần, không DOM. Integrator nối nút/tab trong Rigapro.html sau; FEATURE_MAP 2.060 giữ nguyên tổng.',
  };
}

function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function round2(v) { return +v.toFixed(2); }
function round4(v) { return +v.toFixed(4); }
function isVec3(v) { return Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n)); }

export function restPose(profile) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('restPose: cần profile có bones[]');
  const pose = {};
  for (const b of profile.bones) pose[b.name] = { rotDeg: [0, 0, 0], pos: [...(b.pos || [0, 0, 0])] };
  return pose;
}

export function countClipKeys(clip) {
  let keys = 0; let tracks = 0;
  for (const tr of Object.values(clip?.tracks ?? {})) { tracks += 1; keys += (tr.times || []).length; }
  return { keys, tracks };
}

// ===========================================================================
// 1. Facial Rig (32 + 56 + 58) — tay tách riêng
// ===========================================================================
// Weight nào thuộc vùng mặt nào (để nhóm bảng theo mắt / miệng / mày / hàm).
export const FACIAL_WEIGHT_REGIONS = Object.freeze({
  jawOpen: 'jaw', jawSide: 'jaw', jawForward: 'jaw',
  browRaise: 'brow', browLower: 'brow',
  eyeSquint: 'eye', eyeWide: 'eye',
  cheekRaise: 'cheek', noseWrinkle: 'nose',
  mouthCorner: 'mouth', lipPucker: 'mouth', lipStretch: 'mouth',
  lipPress: 'mouth', mouthOpen: 'mouth',
});
export const FACIAL_REGION_LABELS = Object.freeze({
  eye: 'Mắt', mouth: 'Miệng', brow: 'Lông mày', jaw: 'Hàm',
  cheek: 'Má', nose: 'Mũi', other: 'Khác',
});

function regionOfExpression(weights) {
  const regions = new Set();
  for (const k of Object.keys(weights || {})) regions.add(FACIAL_WEIGHT_REGIONS[k] || 'other');
  return [...regions].sort();
}

// listFacialTable(profile) — liệt kê biểu cảm + xương mặt theo vùng.
// Tay KHÔNG nằm trong danh sách này (xem listHandTable riêng).
export function listFacialTable(profile) {
  const names = listFacialExpressions();
  const expressions = names.map((name) => {
    const weights = facialExpressionWeights(name);
    const regions = regionOfExpression(weights);
    return {
      name, regions,
      regionLabels: regions.map((r) => FACIAL_REGION_LABELS[r] || r),
      weights, weightCount: Object.keys(weights).length,
    };
  });
  const bonesByRegion = {};
  for (const [region, bones] of Object.entries(FACIAL_REGIONS)) {
    const inProfile = profile && Array.isArray(profile.bones)
      ? bones.filter((b) => profile.bones.some((pb) => pb.name === b)) : [...bones];
    bonesByRegion[region] = { bones, inProfile, inProfileCount: inProfile.length };
  }
  return {
    panel: 'facial', expressions, expressionCount: expressions.length,
    regions: Object.keys(FACIAL_REGIONS),
    bonesByRegion,
    handSeparated: true,
    handNote: 'Tay/ngón KHÔNG nằm trong bảng mặt — xem listHandTable() (module 32 HAND_POSES + module 57).',
  };
}

// listHandTable() — mục tay tách riêng: pose tay + ngón.
export function listHandTable() {
  const poses = listHandPoses();
  return {
    panel: 'facial-hand', separatedFrom: 'facial',
    poses: poses.map((name) => ({ name, weights: deepCopy(HAND_POSES[name] || {}) })),
    poseCount: poses.length, fingers: [...FINGERS],
    note: 'Pose tay (module 32) tách khỏi biểu cảm mặt; đo ngón bằng module 57 (không thuộc bảng này).',
  };
}

// setExpression(pose, profile, name, amount 0..1) — đặt giá trị biểu cảm,
// đo lại bằng module 56. Trả pose mới (không mutate pose vào).
export function setExpression(pose, profile, name, amount = 1) {
  if (!FACIAL_EXPRESSIONS[name]) throw new Error(`setExpression: biểu cảm không có '${name}' (${listFacialExpressions().join(' | ')})`);
  const raw = Number(amount);
  if (!Number.isFinite(raw)) throw new Error('setExpression: amount phải là số 0..1');
  const clamped = clamp(raw, 0, 1);
  const base = facialExpressionWeights(name);
  const weights = {};
  for (const [k, v] of Object.entries(base)) weights[k] = +(v * clamped).toFixed(4);
  const outPose = applyFacialWeights(pose || {}, weights);
  const measured = measureExpression(outPose, profile);
  let score = null;
  try { score = scoreExpression(measured, name); } catch { score = null; }
  return {
    ok: true, expression: name, amount: clamped, clamped: clamped !== raw,
    weights, pose: outPose, measured,
    score: score ? score.score : null,
    scoreCompared: score ? score.compared : 0,
    jawOpenDeg: measured.jawOpenDeg, jawOpen01: measured.jawOpen01,
  };
}

// previewExpression(profile, name, amount) — phát thử: pose áp dụng +
// đo + phân loại lại xem có đúng biểu cảm đó không (module 56).
export function previewExpression(profile, name, amount = 1) {
  const base = restPose(profile);
  const applied = setExpression(base, profile, name, amount);
  let classified = null;
  try { classified = classifyExpression(applied.pose, profile); } catch { classified = null; }
  return {
    ...applied,
    preview: true,
    classifiedBest: classified ? classified.best.expression : null,
    classifiedScore: classified ? classified.best.score : null,
    matchesTarget: classified ? classified.best.expression === name : null,
  };
}

// buildExpressionClipTable(profile, name) — clip biểu cảm procedural (58).
export function buildExpressionClipTable(profile, name) {
  if (!EXPRESSION_WEIGHTS[name]) throw new Error(`buildExpressionClipTable: biểu cảm không có '${name}' (${listExpressionClips().join(' | ')})`);
  const built = buildExpressionClip(profile, name);
  return {
    name, clip: built.clip, weights: built.weights,
    frames: built.clip.tracks.jaw.times.length,
    durationS: built.clip.duration, fps: built.clip.fps,
    peakJawDeg: built.peakJawDeg, peakFrame: built.peakFrame,
    loopErrorDeg: built.loopErrorDeg,
  };
}

// ===========================================================================
// 2. Secondary Rig (36 + 50 + 35)
// ===========================================================================
export const SECONDARY_DEFAULTS = Object.freeze({ stiffness: 25, damping: 3, gain: 0.7 });

function tailBonesOf(profile) {
  return (profile?.bones || []).filter((b) => /^tail_\d+$/.test(b.name))
    .map((b) => b.name)
    .sort((a, b) => parseInt(a.split('_')[1], 10) - parseInt(b.split('_')[1], 10));
}

// listSecondaryItems(profile) — tóc / vải / đuôi / vũ khí (chưa có state).
export function listSecondaryItems(profile) {
  const items = [];
  for (const preset of listHairPresets()) {
    const rig = buildHairRig(profile, preset);
    const bones = rig.strands.flatMap((s) => s.bones);
    items.push({
      id: `hair:${preset}`, kind: 'hair', label: rig.label, preset,
      bones, boneCount: bones.length, strands: rig.strands.length,
      stiffness: HAIR_PRESETS[preset].stiffness, damping: HAIR_PRESETS[preset].damping,
      spring: true, windGain: HAIR_PRESETS[preset].windGain,
    });
  }
  for (const kind of listClothKinds()) {
    const rig = buildClothRig(kind);
    const bones = rig.chains.flatMap((c) => c.bones);
    items.push({
      id: `cloth:${kind}`, kind: 'cloth', label: rig.label, preset: kind,
      bones, boneCount: bones.length, chains: rig.chains.length,
      stiffness: CLOTH_KINDS[kind].stiffness, damping: CLOTH_KINDS[kind].damping,
      spring: true, windGain: CLOTH_KINDS[kind].windGain,
    });
  }
  const tail = tailBonesOf(profile);
  if (tail.length) {
    items.push({
      id: 'tail', kind: 'tail', label: 'Tail', preset: 'tail',
      bones: tail, boneCount: tail.length, chains: 1,
      stiffness: SECONDARY_DEFAULTS.stiffness, damping: SECONDARY_DEFAULTS.damping,
      spring: true, windGain: 0,
    });
  }
  for (const id of listWeapons()) {
    const w = buildWeaponRig(id);
    items.push({
      id: `weapon:${id}`, kind: 'accessory', label: w?.label || id, preset: id,
      bones: w?.bones || [], boneCount: (w?.bones || []).length, chains: 0,
      stiffness: null, damping: null, spring: false, windGain: 0,
      rigid: true,
      note: 'Vũ khí cứng — gắn theo tay, không có lò xo secondary.',
    });
  }
  return { items, itemCount: items.length,
    kinds: { hair: listHairPresets().length, cloth: listClothKinds().length,
      tail: tail.length ? 1 : 0, accessory: listWeapons().length } };
}

export function createSecondaryTableState(profile, opts = {}) {
  const listed = listSecondaryItems(profile);
  const items = listed.items.map((it) => ({
    ...it, bones: [...it.bones],
    enabled: opts.enabledIds ? opts.enabledIds.includes(it.id) : false,
    stiffness: it.stiffness ?? SECONDARY_DEFAULTS.stiffness,
    damping: it.damping ?? SECONDARY_DEFAULTS.damping,
    gain: opts.gain ?? SECONDARY_DEFAULTS.gain,
  }));
  return {
    panel: 'secondary', items,
    wind: { directionDeg: opts.windDirectionDeg ?? 0, strength: opts.windStrength ?? 0 },
    defaults: { ...SECONDARY_DEFAULTS },
    enabledCount: items.filter((i) => i.enabled).length,
  };
}

function findSecondaryItem(state, id) {
  const item = (state?.items || []).find((i) => i.id === id);
  if (!item) throw new Error(`secondary: không có mục '${id}'`);
  return item;
}

// toggleSecondaryItem(state, id, enabled) — bật/tắt 1 mục (trả state mới).
export function toggleSecondaryItem(state, id, enabled) {
  const next = deepCopy(state);
  const item = findSecondaryItem(next, id);
  item.enabled = enabled !== false;
  next.enabledCount = next.items.filter((i) => i.enabled).length;
  return { state: next, item: deepCopy(item), enabled: item.enabled };
}

// setSecondaryParams(state, id, {stiffness, damping, gain}) — độ nảy/trễ.
export function setSecondaryParams(state, id, params = {}) {
  const next = deepCopy(state);
  const item = findSecondaryItem(next, id);
  if (item.spring === false) throw new Error(`setSecondaryParams: '${id}' là phụ kiện cứng (vũ khí) — không có lò xo để chỉnh`);
  const changed = {};
  if (params.stiffness !== undefined) {
    if (!(params.stiffness >= 0 && params.stiffness <= 500)) throw new Error('setSecondaryParams: stiffness phải trong 0..500');
    item.stiffness = params.stiffness; changed.stiffness = params.stiffness;
  }
  if (params.damping !== undefined) {
    if (!(params.damping >= 0 && params.damping <= 50)) throw new Error('setSecondaryParams: damping phải trong 0..50');
    item.damping = params.damping; changed.damping = params.damping;
  }
  if (params.gain !== undefined) {
    if (!(params.gain >= 0 && params.gain <= 2)) throw new Error('setSecondaryParams: gain phải trong 0..2');
    item.gain = params.gain; changed.gain = params.gain;
  }
  return { state: next, item: deepCopy(item), changed };
}

function chainsOfEnabledItems(state) {
  const hair = []; const cloth = []; const tail = [];
  for (const it of state.items || []) {
    if (!it.enabled || !it.spring) continue;
    if (it.kind === 'hair') hair.push([...it.bones]);
    else if (it.kind === 'cloth') cloth.push([...it.bones]);
    else if (it.kind === 'tail') tail.push([...it.bones]);
  }
  return { hair, cloth, tail };
}

// measureSecondaryTable(clip, profile, state) — đo biên độ rung khi phát clip.
export function measureSecondaryTable(clip, profile, state, opts = {}) {
  const chains = chainsOfEnabledItems(state);
  const enabledItems = (state.items || []).filter((i) => i.enabled && i.spring);
  if (!enabledItems.length) {
    return { ok: true, enabledItems: 0, maxSecondaryDeg: 0, perBone: [], perItem: [], lag: [],
      note: 'Chưa bật mục secondary nào — bật 1 mục rồi đo lại.' };
  }
  const stiffness = opts.stiffness ?? SECONDARY_DEFAULTS.stiffness;
  const damping = opts.damping ?? SECONDARY_DEFAULTS.damping;
  const gain = opts.gain ?? SECONDARY_DEFAULTS.gain;
  const sim = simulateSecondaryMotion(clip, profile, {
    stiffness, damping, gain, chains, wind: state.wind || { directionDeg: 0, strength: 0 },
  });
  const perBone = [];
  for (const bone of sim.report.bones) {
    try { perBone.push(measureAmplitude(sim.clip, bone)); } catch { /* track thiếu — bỏ qua */ }
  }
  const perItem = enabledItems.map((it) => {
    const amps = perBone.filter((p) => it.bones.includes(p.bone));
    const max = amps.length ? Math.max(...amps.map((a) => a.maxAbsDeg)) : 0;
    const p2p = amps.length ? Math.max(...amps.map((a) => a.peakToPeakDeg)) : 0;
    return { id: it.id, kind: it.kind, label: it.label, bones: it.bones.length,
      maxAbsDeg: round4(max), peakToPeakDeg: round4(p2p) };
  });
  const lag = [];
  for (const it of enabledItems) {
    const tip = it.bones[it.bones.length - 1];
    const driver = it.kind === 'hair' ? 'head' : 'hips';
    try {
      const l = measurePhaseLag(sim.clip, driver, tip, { fps: clip.fps ?? 30 });
      lag.push({ id: it.id, driver, follower: tip, lagFrames: l.lagFrames, lagSeconds: l.lagSeconds });
    } catch (e) { lag.push({ id: it.id, driver, follower: tip, error: e.message }); }
  }
  return {
    ok: true, enabledItems: enabledItems.length,
    maxSecondaryDeg: sim.maxSecondaryDeg,
    drivers: sim.report.drivers,
    wind: sim.report.wind,
    perBone, perItem, lag,
  };
}

// bakeSecondaryTable(clip, profile, state) — bake rung secondary vào clip.
export function bakeSecondaryTable(clip, profile, state, opts = {}) {
  const chains = chainsOfEnabledItems(state);
  const baked = bakeSecondaryPlayback(clip, profile, {
    stiffness: opts.stiffness ?? SECONDARY_DEFAULTS.stiffness,
    damping: opts.damping ?? SECONDARY_DEFAULTS.damping,
    gain: opts.gain ?? SECONDARY_DEFAULTS.gain,
    chains, wind: state.wind || { directionDeg: 0, strength: 0 },
  });
  return { clip: baked.clip, maxSecondaryDeg: baked.maxSecondaryDeg,
    bones: baked.bones, boneCount: baked.bones.length };
}

// ===========================================================================
// 3. Rig Automation (07/08 + 10/68/78 + 88 + 81 + 20/42/90-91)
// ===========================================================================
export const AUTOMATION_STEPS = Object.freeze([
  { id: 'auto-rig', label: 'Auto-rig 1 bấm', modules: ['07', '08'] },
  { id: 'ikfk-snap', label: 'Auto IK/FK snap', modules: ['10', '68', '78'] },
  { id: 'mirror', label: 'Auto mirror', modules: ['88'] },
  { id: 'weight-normalize', label: 'Auto weight normalize', modules: ['81'] },
  { id: 'validate', label: 'Auto validate', modules: ['20', '42', '90', '91'] },
]);

function bentSamplePose(profile) {
  const pose = restPose(profile);
  if (pose.upperArm_L) pose.upperArm_L.rotDeg = [0, 0, -60];
  if (pose.lowerArm_L) pose.lowerArm_L.rotDeg = [0, 0, -40];
  if (pose.upperLeg_L) pose.upperLeg_L.rotDeg = [20, 0, 0];
  if (pose.lowerLeg_L) pose.lowerLeg_L.rotDeg = [-30, 0, 0];
  return pose;
}

function maxPoseRotDiffDeg(poseA, poseB) {
  let max = 0;
  for (const name of Object.keys(poseA || {})) {
    const a = poseA[name]?.rotDeg; const b = poseB[name]?.rotDeg;
    if (!isVec3(a) || !isVec3(b)) continue;
    for (let k = 0; k < 3; k++) max = Math.max(max, Math.abs(a[k] - b[k]));
  }
  return round4(max);
}

// runAutomationStep(profile, inputs, stepId) — chạy 1 bước, trả tiến trình.
export function runAutomationStep(profile, inputs = {}, stepId) {
  const step = AUTOMATION_STEPS.find((s) => s.id === stepId);
  if (!step) throw new Error(`runAutomationStep: bước không có '${stepId}' (${AUTOMATION_STEPS.map((s) => s.id).join(' | ')})`);
  const started = Date.now();
  try {
    let measured = null; let detail = '';
    if (stepId === 'auto-rig') {
      if (!inputs.meshBounds) throw new Error('auto-rig cần inputs.meshBounds {min:[x,y,z], max:[x,y,z]}');
      const r = autoRig(profile, inputs.meshBounds);
      measured = { bonesPlaced: r.bones.length, scale: round4(r.scale),
        warningCount: r.warnings.length,
        heightMeasuredM: r.measurements?.heightM ?? null };
      detail = `${r.bones.length} xương đặt, scale ${measured.scale}, ${r.warnings.length} cảnh báo`;
    } else if (stepId === 'ikfk-snap') {
      const pose = inputs.pose || bentSamplePose(profile);
      const chains = Object.entries(profile.ikChains || {})
        .map(([name, c]) => normalizeChainSpec(profile, { name, ...c }));
      if (!chains.length) throw new Error('ikfk-snap: profile không có ikChains');
      const perChain = chains.map((chain) => {
        const fk2ik = snapFkToIkMeasured(profile, pose, chain);
        const ik2fk = snapIkToFkMeasured(profile, pose, chain,
          { pos: fk2ik.targetPos, polePos: fk2ik.polePos });
        return { chain: chain.name,
          targetPos: fk2ik.targetPos.map((v) => round4(v)),
          roundTripDevDeg: fk2ik.roundTripDevDeg, roundTripErrMm: fk2ik.roundTripErrMm,
          ikToFkMaxDirDevDeg: ik2fk.maxDirDevDeg, ikToFkMaxPosErrMm: ik2fk.maxPosErrMm };
      });
      measured = { chains: perChain.length,
        maxRoundTripDevDeg: Math.max(...perChain.map((c) => c.roundTripDevDeg)),
        maxRoundTripErrMm: Math.max(...perChain.map((c) => c.roundTripErrMm)),
        perChain };
      detail = `${perChain.length} chain, round-trip lệch tối đa ${measured.maxRoundTripDevDeg}° / ${measured.maxRoundTripErrMm} mm`;
    } else if (stepId === 'mirror') {
      const pose = inputs.pose || bentSamplePose(profile);
      const once = mirrorPose(pose);
      const twice = mirrorPose(once.pose);
      const roundTripErrDeg = maxPoseRotDiffDeg(pose, twice.pose);
      const pairs = detectMirrorPairs(profile);
      measured = { mirroredBones: once.mirrored.length, skippedBones: once.skipped.length,
        skipped: once.skipped, mirrorPairs: pairs?.pairs?.length ?? pairs?.length ?? null,
        roundTripErrDeg };
      detail = `gương ${once.mirrored.length} xương, bỏ qua ${once.skipped.length}, gương 2 lần lệch ${roundTripErrDeg}°`;
    } else if (stepId === 'weight-normalize') {
      if (!inputs.weightData) throw new Error('weight-normalize cần inputs.weightData {positions, weights}');
      const r = normalizeWeightsMeasured(inputs.weightData, inputs.weightOpts || {});
      measured = { ...r.report, weights: r.data.weights };
      detail = `${r.report.changedVertices}/${r.report.vertexCount} đỉnh đổi, sai số tổng ${r.report.maxSumErrorBefore} → ${r.report.maxSumErrorAfter}`;
    } else if (stepId === 'validate') {
      const clip = inputs.clip || CLIPS_13.Idle(profile);
      const vClip = validateClip(clip, profile);
      const vRig = validateProfileRig(profile);
      const err = runAllErrorChecks(inputs.rig || {}, inputs.errorClip || null);
      measured = { clipName: clip.name, clipOk: vClip.ok, clipFail: vClip.failCount,
        clipWarn: vClip.warnCount, wristTravelM: vClip.wristTravelM, footTravelM: vClip.footTravelM,
        profileOk: vRig.ok, boneCount: vRig.boneCount,
        errorChecks: { totalScore: err.totalScore, grade: err.grade,
          passed: err.passed, warned: err.warned, failed: err.failed, skipped: err.skipped } };
      detail = `clip ${clip.name} ${vClip.ok ? 'PASS' : 'FAIL'} (${vClip.failCount} fail), profile ${vRig.ok ? 'PASS' : 'FAIL'}, 10.3: ${err.failed} fail / ${err.skipped} skipped`;
    }
    return { id: step.id, label: step.label, modules: [...step.modules],
      status: 'ok', percent: 100, measured, detail, ms: Date.now() - started };
  } catch (e) {
    return { id: step.id, label: step.label, modules: [...step.modules],
      status: 'fail', percent: 0, measured: null, detail: '', error: e.message, ms: Date.now() - started };
  }
}

// runRigAutomation(profile, inputs, {only}) — chạy hết các bước, trả tiến trình.
export function runRigAutomation(profile, inputs = {}, opts = {}) {
  const wanted = opts.only || AUTOMATION_STEPS.map((s) => s.id);
  const steps = [];
  let done = 0;
  for (const id of wanted) {
    const r = runAutomationStep(profile, inputs, id);
    steps.push(r);
    if (r.status === 'ok') done += 1;
  }
  const total = steps.length;
  return {
    panel: 'automation', steps, done, total,
    percent: total ? Math.round((done / total) * 100) : 0,
    ok: done === total, failed: steps.filter((s) => s.status === 'fail').map((s) => s.id),
    currentStep: steps.find((s) => s.status === 'fail')?.id || null,
  };
}

// ===========================================================================
// 4. Rig Validation (20 + 42 + 90-91)
// ===========================================================================
export const AUTO_FIXABLE_CHECK_IDS = Object.freeze(['boneInfluence', 'unexpectedRotation', 'weightLeakage']);

// runRigValidationTable(profile, clip, rig, opts) — bảng kiểm 1 bấm.
// rig: object cho module 91 {mesh, poses, regions, weights, boneNames,
//   bonePositions, vertexPositions, clip:{frames:[{frame, angles}]}} —
//   trường nào thiếu thì kiểm tra đó skipped (ghi rõ, không giả pass).
export function runRigValidationTable(profile, clip, rig = {}, opts = {}) {
  const categories = [];
  const vRig = validateProfileRig(profile);
  categories.push({ id: 'profile-rig', label: 'Rig profile', modules: ['20'],
    status: vRig.ok ? 'pass' : 'fail',
    measured: { boneCount: vRig.boneCount, errors: vRig.errors, warnings: vRig.warnings,
      duplicateNames: vRig.duplicateNames, missingParents: vRig.missingParents,
      badLengths: vRig.badLengths, missingCore: vRig.missingCore } });
  const vClip = validateClip(clip, profile);
  categories.push({ id: 'clip-deform', label: 'Clip biến dạng', modules: ['20'],
    status: vClip.ok ? 'pass' : 'fail',
    measured: { clipName: vClip.clipName, frames: vClip.frames, duration: vClip.duration,
      fps: vClip.fps, failCount: vClip.failCount, warnCount: vClip.warnCount,
      wristTravelM: vClip.wristTravelM, footTravelM: vClip.footTravelM,
      tailTravelM: vClip.tailTravelM, flags: vClip.flags } });
  const vExt = validateAnimationExtended(clip, profile, { validateClip });
  categories.push({ id: 'animation-extended', label: 'Animation mở rộng', modules: ['42'],
    status: vExt.ok ? (vExt.warningCount ? 'warn' : 'pass') : 'fail',
    measured: { ok: vExt.ok, errors: vExt.errors, warnings: vExt.warnings,
      errorCount: vExt.errorCount, warningCount: vExt.warningCount, checks: vExt.checks } });
  const err = runAllErrorChecks(rig, opts.errorClip || null);
  categories.push({ id: 'error-checks-103', label: 'Kiểm tra lỗi 10.3 (12 mục)', modules: ['90', '91'],
    status: err.failed ? 'fail' : err.warned ? 'warn' : err.skipped === 12 ? 'skipped' : 'pass',
    measured: { totalScore: err.totalScore, grade: err.grade,
      passed: err.passed, warned: err.warned, failed: err.failed, skipped: err.skipped,
      checks: err.checks.map((c) => ({ id: c.id, name: c.name, severity: c.severity,
        score: c.score, value: c.value, unit: c.unit, skipped: !!c.skipped })) } });
  const summary = { pass: 0, warn: 0, fail: 0, skipped: 0 };
  for (const c of categories) summary[c.status === 'skipped' ? 'skipped' : c.status] += 1;
  return { panel: 'validation', categories, summary,
    overall: summary.fail ? 'fail' : summary.warn ? 'warn' : 'pass',
    errorChecksRaw: err };
}

// listAutoFixable(validationResult) — mục nào sửa tự động được (91).
export function listAutoFixable(validationResult) {
  const cat = (validationResult?.categories || []).find((c) => c.id === 'error-checks-103');
  const checks = cat?.measured?.checks || [];
  const fixable = [];
  const manual = [];
  for (const c of checks) {
    if (c.skipped || c.severity === 'pass') continue;
    if (AUTO_FIXABLE_CHECK_IDS.includes(c.id)) fixable.push({ ...c, autoFix: true });
    else manual.push({ ...c, autoFix: false });
  }
  return { fixable, manual,
    fixableCount: fixable.length, manualCount: manual.length,
    note: 'Chỉ 3 loại có thuật toán sửa tự động an toàn (module 91); 9 loại còn lại chỉ có hướng dẫn sửa tay.' };
}

// applyValidationFixes(validationResult, context) — gọi 91, đo lại trước/sau.
export function applyValidationFixes(validationResult, context = {}) {
  const raw = validationResult?.errorChecksRaw;
  if (!raw) throw new Error('applyValidationFixes: cần kết quả runRigValidationTable (có errorChecksRaw)');
  const fixed = fixAllFixable(raw, context);
  return {
    fixed: fixed.fixed, unfixed: fixed.unfixed,
    beforeScore: fixed.beforeScore, afterScore: fixed.afterScore,
    scoreDelta: fixed.scoreDelta,
    clip: fixed.clip, weights: fixed.weights,
    fixedCount: fixed.fixed.length, unfixedCount: fixed.unfixed.length,
  };
}

// ===========================================================================
// 5. Animation Testing — 12 clip (13/14 + 58) + kiểm 20/42
// ===========================================================================
export const RIG_TABLE_CLIP_DEFS = Object.freeze([
  { name: 'Idle', kind: 'body', builder: '13' },
  { name: 'Walk', kind: 'body', builder: '13' },
  { name: 'Run', kind: 'body', builder: '13' },
  { name: 'Attack', kind: 'body', builder: '14' },
  { name: 'Thrust', kind: 'body', builder: '14' },
  { name: 'Slash', kind: 'body', builder: '14' },
  { name: 'Jump', kind: 'body', builder: '14' },
  { name: 'Hurt', kind: 'body', builder: '14' },
  { name: 'Death', kind: 'body', builder: '14' },
  { name: 'Expr_Smile', kind: 'facial', builder: '58', expression: 'Smile' },
  { name: 'Expr_Laugh', kind: 'facial', builder: '58', expression: 'Laugh' },
  { name: 'Expr_Surprised', kind: 'facial', builder: '58', expression: 'Surprised' },
]);

export function buildRigTableClip(profile, name) {
  const def = RIG_TABLE_CLIP_DEFS.find((d) => d.name === name);
  if (!def) throw new Error(`buildRigTableClip: clip không có '${name}' (${RIG_TABLE_CLIP_DEFS.map((d) => d.name).join(' | ')})`);
  if (def.builder === '13') return CLIPS_13[def.name](profile);
  if (def.builder === '14') return CLIPS_14[def.name](profile);
  return buildExpressionClip(profile, def.expression).clip;
}

// listRigTableClips(profile) — 12 clip: tên, số frame, độ dài.
export function listRigTableClips(profile) {
  return RIG_TABLE_CLIP_DEFS.map((def) => {
    const clip = buildRigTableClip(profile, def.name);
    const frames = Math.max(0, ...Object.values(clip.tracks).map((t) => t.times.length));
    const { keys, tracks } = countClipKeys(clip);
    return { name: def.name, kind: def.kind, builder: def.builder,
      frames, durationS: round4(clip.duration), fps: clip.fps,
      tracks, keys, procedural: !!clip.procedural };
  });
}

// playClip(clip, {time}) — "phát" = lấy mẫu pose tại thời điểm t (module 43).
// Không render thật; integrator dùng pose này để vẽ frame lên viewer.
export function playClip(clip, { time = 0 } = {}) {
  if (!clip || typeof clip !== 'object' || !clip.tracks) throw new Error('playClip: cần 1 clip thuần hợp lệ');
  const t = clamp(Number(time) || 0, 0, clip.duration || 0);
  const pose = samplePoseAt(clip, t);
  const fps = clip.fps || 30;
  return { clipName: clip.name, playing: true, time: round4(t),
    frame: Math.round(t * fps), fps, durationS: clip.duration,
    pose, boneCount: Object.keys(pose).length,
    note: 'Lấy mẫu pose thuần (module 43) — render thật do viewer của integrator làm.' };
}

export function sampleClipFrame(clip, frameIndex) {
  const fps = clip.fps || 30;
  return playClip(clip, { time: frameIndex / fps });
}

// testClip(clip, profile) — kiểm 1 clip: góc khớp, trượt chân, biến dạng.
export function testClip(clip, profile) {
  const v = validateClip(clip, profile);
  const slide = detectFootSliding(clip, profile);
  const flips = detectJointFlip(clip, profile);
  const drift = detectRootDrift(clip, profile);
  const quality = motionQualityScore(clip, profile);
  const pass = v.ok && flips.flipCount === 0;
  return {
    name: clip.name, pass, status: pass ? 'pass' : 'fail',
    validateOk: v.ok, failCount: v.failCount, warnCount: v.warnCount,
    flags: v.flags,
    wristTravelM: v.wristTravelM, footTravelM: v.footTravelM,
    footSlideM: slide.slideM, footSliding: slide.sliding, groundFrames: slide.groundFrames,
    flipCount: flips.flipCount, flips: flips.flips.slice(0, 5),
    rootDriftM: drift.driftM,
    qualityScore: quality.score, qualityGrade: quality.grade,
    penalties: quality.penalties,
    note: 'Foot slide chỉ trừ điểm quality (clip procedural tại chỗ trượt thật) — fail chỉ khi validateClip fail hoặc có joint flip.',
  };
}

// testAllClips(profile) — kiểm hết 12 clip 1 lần, trả bảng tổng.
export function testAllClips(profile) {
  const results = RIG_TABLE_CLIP_DEFS.map((def) => testClip(buildRigTableClip(profile, def.name), profile));
  const passed = results.filter((r) => r.pass).length;
  return { panel: 'animation-testing', results, total: results.length,
    passed, failed: results.length - passed,
    passRatePct: Math.round((passed / results.length) * 100),
    meanQualityScore: round2(results.reduce((s, r) => s + r.qualityScore, 0) / results.length) };
}

// ===========================================================================
// 6. Bake & Optimization (18/43 + 68 + 39 + 61)
// ===========================================================================
// bakePoseClip(clip, fps) — bake pose/clip thành keyframe đều (module 18).
export function bakePoseClip(clip, fps = 30) {
  const before = countClipKeys(clip);
  const baked = bakeClip(clip, fps);
  const after = countClipKeys(baked);
  return { clip: baked, fps, frames: baked.tracks[Object.keys(baked.tracks)[0]]?.times.length ?? 0,
    keysBefore: before.keys, keysAfter: after.keys };
}

// bakeIkToFkTable(clip, profile, chainNames) — bake constraint/IK thành FK (68).
export function bakeIkToFkTable(clip, profile, chainNames = null) {
  const chains = Object.entries(profile.ikChains || {})
    .filter(([name]) => !chainNames || chainNames.includes(name))
    .map(([name, c]) => normalizeChainSpec(profile, { name, ...c }));
  if (!chains.length) throw new Error('bakeIkToFkTable: profile không có ikChains (hoặc chainNames không khớp)');
  const before = countClipKeys(clip);
  const fk2ik = bakeFkToIk(clip, profile, chains);
  const ik2fk = bakeIkToFk(fk2ik.clip, profile, chains);
  const after = countClipKeys(ik2fk.clip);
  return {
    ikClip: fk2ik.clip, fkClip: ik2fk.clip,
    frames: fk2ik.frames, chains: fk2ik.chains,
    fkToIkMaxDeviationDeg: round4(fk2ik.maxDeviationDeg),
    fkToIkMaxPosErrMm: round4(fk2ik.maxPosErrMm),
    ikToFkMaxDeviationDeg: round4(ik2fk.maxDeviationDeg),
    ikToFkMaxPosErrMm: round4(ik2fk.maxPosErrMm),
    ikTracks: Object.keys(fk2ik.clip.tracks).length,
    fkTracks: Object.keys(ik2fk.clip.tracks).length,
    keysBefore: before.keys, keysAfter: after.keys,
    note: 'maxPosErrMm của IK->FK đo thật (không làm tròn về 0); xem docs để biết chain nào lệch.',
  };
}

// reduceClipKeys(clip, tolDeg) — giảm keyframe, đo số key trước/sau (39).
export function reduceClipKeys(clip, tolDeg = 0.5) {
  const before = countClipKeys(clip);
  const r = reduceKeyframesExport(clip, tolDeg);
  const after = countClipKeys(r.clip);
  return { clip: r.clip, tolDeg, keysBefore: before.keys, keysAfter: after.keys,
    removedKeys: r.removedKeys,
    removedPct: before.keys ? round2((100 * r.removedKeys) / before.keys) : 0,
    check: after.keys === before.keys - r.removedKeys };
}

// optimizeProjectSize(project, {tolDeg}) — tối ưu dung lượng project (61+39).
export function optimizeProjectSize(project, { tolDeg = 0.5 } = {}) {
  const before = serializeProject(project);
  let removedKeys = 0;
  const clips = (project.clips || []).map((clip) => {
    const r = reduceKeyframesExport(clip, tolDeg);
    removedKeys += r.removedKeys;
    return r.clip;
  });
  const after = serializeProject({ ...project, clips });
  return { bytesBefore: before.bytes, bytesAfter: after.bytes,
    savedBytes: before.bytes - after.bytes,
    savedPct: before.bytes ? round2((100 * (before.bytes - after.bytes)) / before.bytes) : 0,
    removedKeys, clipsOptimized: clips.length,
    fieldCountBefore: before.fieldCount, fieldCountAfter: after.fieldCount,
    project: { ...project, clips } };
}

// bakeAllTable(clip, profile, opts) — bake từng mục + bake hết 1 lần.
export function bakeAllTable(clip, profile, opts = {}) {
  const fps = opts.fps ?? 30;
  const tolDeg = opts.tolDeg ?? 0.5;
  const stages = [];
  const poseBaked = bakePoseClip(clip, fps);
  stages.push({ id: 'bake-pose', label: 'Bake pose thành keyframe',
    keysBefore: poseBaked.keysBefore, keysAfter: poseBaked.keysAfter, frames: poseBaked.frames });
  let current = poseBaked.clip;
  let ikBaked = null;
  try {
    ikBaked = bakeIkToFkTable(current, profile, opts.chainNames || null);
    stages.push({ id: 'bake-ikfk', label: 'Bake IK thành FK',
      frames: ikBaked.frames, chains: ikBaked.chains,
      maxDeviationDeg: ikBaked.ikToFkMaxDeviationDeg, maxPosErrMm: ikBaked.ikToFkMaxPosErrMm });
    current = ikBaked.fkClip;
  } catch (e) {
    stages.push({ id: 'bake-ikfk', label: 'Bake IK thành FK', skipped: true, error: e.message });
  }
  const reduced = reduceClipKeys(current, tolDeg);
  stages.push({ id: 'reduce-keys', label: 'Giảm keyframe',
    keysBefore: reduced.keysBefore, keysAfter: reduced.keysAfter,
    removedKeys: reduced.removedKeys, removedPct: reduced.removedPct });
  return { stages, clip: reduced.clip,
    keysBefore: countClipKeys(clip).keys, keysAfter: reduced.keysAfter,
    removedKeys: countClipKeys(clip).keys - reduced.keysAfter };
}

// ===========================================================================
// 7. GLB Export (21 + 39 + 61) — GLB tối thiểu viết tay, parse lại được
// ===========================================================================
// previewGlbExport(profile, clips, opts) — xem trước số xương/clip/byte.
export function previewGlbExport(profile, clips, opts = {}) {
  const list = Array.isArray(clips) ? clips : [clips].filter(Boolean);
  const boneCount = (profile?.bones || []).length;
  const boneNames = new Set((profile?.bones || []).map((b) => b.name));
  let channels = 0; let skippedTracks = 0;
  for (const clip of list) {
    for (const bone of Object.keys(clip?.tracks || {})) {
      if (boneNames.has(bone)) channels += 1; else skippedTracks += 1;
    }
  }
  const est = estimateFileSize({ format: 'glb', clip: list[0] || null, profile });
  return { boneCount, clipCount: list.length,
    clipNames: list.map((c) => c.name),
    channels, skippedTracks,
    estimatedBytes: est.estimatedBytes, estimatedParts: est.parts,
    note: est.note,
    warning: skippedTracks
      ? `${skippedTracks} track xương không có trong profile sẽ bị bỏ khi export (vd. clip mặt trên profile chưa mở rộng mặt).`
      : null };
}

// ---- GLB writer tối thiểu (glTF 2.0, không three) --------------------------
function pad4(n) { return Math.ceil(n / 4) * 4; }

function buildGlbBytes(profile, clips) {
  const bones = profile?.bones || [];
  if (!bones.length) throw new Error('buildGlbBytes: profile không có bones[]');
  const boneIndex = new Map(bones.map((b, i) => [b.name, i]));
  const rootIdx = bones.findIndex((b) => b.parent == null);
  if (rootIdx < 0) throw new Error('buildGlbBytes: profile không có xương gốc (parent null)');

  const chunks = []; // {data: TypedArray, view: {bufferView fields}, accessor}
  const bufferViews = [];
  const accessors = [];
  let binLength = 0;
  const pushData = (typed, { componentType, type, count }) => {
    const byteLength = typed.byteLength;
    const padded = pad4(byteLength);
    const viewIndex = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset: binLength, byteLength });
    accessors.push({ bufferView: viewIndex, componentType, count, type });
    chunks.push({ typed, padded });
    binLength += padded;
    return accessors.length - 1;
  };

  // 1. Inverse bind matrices (identity) cho skin.
  const ibm = new Float32Array(bones.length * 16);
  for (let i = 0; i < bones.length; i++) ibm[i * 16] = 1, ibm[i * 16 + 5] = 1, ibm[i * 16 + 10] = 1, ibm[i * 16 + 15] = 1;
  const ibmAcc = pushData(ibm, { componentType: 5126, type: 'MAT4', count: bones.length });

  // 2. Mesh tam giác tối thiểu (gắn skin, joint 0 = xương gốc).
  const pos = new Float32Array([0, 0.92, 0, 0.05, 0.92, 0, 0, 0.97, 0.05]);
  const posAcc = pushData(pos, { componentType: 5126, type: 'VEC3', count: 3 });
  const idx = new Uint16Array([0, 1, 2]);
  const idxAcc = pushData(idx, { componentType: 5123, type: 'SCALAR', count: 3 });
  const joints = new Uint16Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const jointsAcc = pushData(joints, { componentType: 5123, type: 'VEC4', count: 3 });
  const weights = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]);
  const weightsAcc = pushData(weights, { componentType: 5126, type: 'VEC4', count: 3 });

  // 3. Animations: mỗi track xương -> sampler (times + quat).
  const animations = [];
  let exportedChannels = 0; let skippedTracks = 0;
  for (const clip of clips) {
    const samplers = []; const channels = [];
    for (const [bone, track] of Object.entries(clip?.tracks || {})) {
      const nodeIdx = boneIndex.get(bone);
      if (nodeIdx === undefined) { skippedTracks += 1; continue; }
      const times = new Float32Array(track.times.map((t) => +t));
      const quats = new Float32Array(track.rotationsDeg.length * 4);
      track.rotationsDeg.forEach((e, i) => {
        const q = eulerDegToQuat(e || [0, 0, 0]);
        quats[i * 4] = q[0]; quats[i * 4 + 1] = q[1]; quats[i * 4 + 2] = q[2]; quats[i * 4 + 3] = q[3];
      });
      const inAcc = pushData(times, { componentType: 5126, type: 'SCALAR', count: times.length });
      const outAcc = pushData(quats, { componentType: 5126, type: 'VEC4', count: track.rotationsDeg.length });
      samplers.push({ input: inAcc, output: outAcc, interpolation: 'LINEAR' });
      channels.push({ sampler: samplers.length - 1, target: { node: nodeIdx, path: 'rotation' } });
      exportedChannels += 1;
    }
    if (channels.length) animations.push({ name: clip.name || 'clip', samplers, channels });
  }

  // 4. Nodes: 1 node / xương, translation = pos local của profile.
  const nodes = bones.map((b) => {
    const node = { name: b.name, translation: [...(b.pos || [0, 0, 0])] };
    const children = bones.map((c, i) => (c.parent === b.name ? i : -1)).filter((i) => i >= 0);
    if (children.length) node.children = children;
    return node;
  });
  nodes[rootIdx].mesh = 0;
  nodes[rootIdx].skin = 0;

  const json = {
    asset: { version: '2.0', generator: 'RIGA-2.4-rig-table/92' },
    scene: 0, scenes: [{ nodes: [rootIdx] }],
    nodes,
    meshes: [{ name: 'rig-table-proxy', primitives: [{ attributes: { POSITION: posAcc, JOINTS_0: jointsAcc, WEIGHTS_0: weightsAcc }, indices: idxAcc, mode: 4 }] }],
    materials: [{ name: 'rig-table-default', pbrMetallicRoughness: { baseColorFactor: [0.8, 0.8, 0.8, 1], metallicFactor: 0, roughnessFactor: 1 } }],
    skins: [{ joints: bones.map((_, i) => i), skeleton: rootIdx, inverseBindMatrices: ibmAcc }],
    animations,
  };
  const jsonText = JSON.stringify(json);
  const jsonBytes = new TextEncoder().encode(jsonText);
  const jsonPadded = pad4(jsonBytes.length);
  const binPadded = pad4(binLength);
  const totalLength = 12 + 8 + jsonPadded + 8 + binPadded;
  const out = new Uint8Array(totalLength);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x46546c67, true); // 'glTF'
  view.setUint32(4, 2, true);
  view.setUint32(8, totalLength, true);
  view.setUint32(12, jsonPadded, true);
  view.setUint32(16, 0x4e4f534a, true); // 'JSON'
  out.set(jsonBytes, 20);
  // JSON pad bằng space (0x20) theo spec.
  out.fill(0x20, 20 + jsonBytes.length, 20 + jsonPadded);
  const binStart = 20 + jsonPadded;
  view.setUint32(binStart, binPadded, true);
  view.setUint32(binStart + 4, 0x004e4942, true); // 'BIN\0'
  let offset = binStart + 8;
  for (const c of chunks) {
    out.set(new Uint8Array(c.typed.buffer, c.typed.byteOffset, c.typed.byteLength), offset);
    offset += c.padded;
  }
  return { bytes: out, exportedChannels, skippedTracks, jsonBytes: jsonBytes.length, binBytes: binLength };
}

// exportGlb(profile, clips, opts) — export GLB thật + parse lại kiểm.
export function exportGlb(profile, clips, opts = {}) {
  const list = Array.isArray(clips) ? clips : [clips].filter(Boolean);
  if (!list.length) throw new Error('exportGlb: cần ít nhất 1 clip');
  const preview = previewGlbExport(profile, list, opts);
  const built = buildGlbBytes(profile, list);
  const header = validateExportedGlb(built.bytes);
  const parsed = parseGlb(built.bytes);
  const counts = parsed.ok ? countGlbContents(parsed.json) : null;
  const roundTrip = verifyExportedGlbRoundTrip(built.bytes, {
    bones: preview.boneCount, clips: preview.clipCount, tracks: preview.channels,
  });
  return {
    ok: header.ok && parsed.ok && roundTrip.ok,
    bytes: built.bytes, byteLength: built.bytes.length,
    preview, header, parseOk: parsed.ok,
    counts, roundTrip,
    exportedChannels: built.exportedChannels, skippedTracks: built.skippedTracks,
    jsonBytes: built.jsonBytes, binBytes: built.binBytes,
  };
}
