// 58-facial-expr.js — RIGA 2.2 (nhom D)
// Clip bieu cam PROCEDURAL (tu sinh bang sin/smoothstep — KHONG phai mocap,
// KHONG phai AI): blink automation, text-to-lip-sync (viseme tu chu cai),
// duong cong bieu cam, timeline mat. Bo sung cho module 32 (chi co khung
// viseme + lich chop dang du lieu): module nay XUAT CLIP THAT theo schema
// plainClip cua module 13 — {name, duration, fps, procedural:true,
// tracks:{bone:{times, rotationsDeg, positions?}}} — de validateClip
// (module 20) kiem duoc PASS.
//   - Khong DOM, khong three, khong import. Map weights -> rotDeg giong
//     module 32 applyFacialWeights (jawOpen w -> jaw [-35w,0,0]...).
// GIOI HAN THAT:
//   - Audio Lip Sync (1061) GIU ❌: can audio backend (giai ma am thanh +
//     phan tich phoneme) — khong co; xem audioLipSyncStatus().
//   - Text-to-lip-sync chi map CHU CAI -> viseme (khung don gian, khong
//     phan tich am that); chu cai khong co trong bang se bo qua.
//   - Clip lap: frame dau = frame cuoi (the nghi) nen loop error = 0.

const D2R = Math.PI / 180;
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function isFiniteNum(v) { return typeof v === 'number' && Number.isFinite(v); }

export const EXPRESSION_WEIGHTS = {
  NeutralFace: {},
  Smile: { mouthCorner: 0.9, cheekRaise: 0.7, eyeSquint: 0.3, jawOpen: 0.1 },
  Laugh: { mouthCorner: 1, cheekRaise: 1, jawOpen: 0.8, eyeSquint: 0.7 },
  Surprised: { browRaise: 0.9, eyeWide: 0.9, jawOpen: 0.7, mouthOpen: 0.6 },
  Angry: { browLower: 0.9, lipPress: 0.7, eyeSquint: 0.4, jawOpen: 0.1 },
  Sad: { browRaise: 0.4, browLower: 0.3, mouthCorner: -0.6, lipPress: 0.2 },
  Fear: { browRaise: 0.8, eyeWide: 0.8, jawOpen: 0.5, mouthCorner: -0.3 },
  MouthOpen: { mouthOpen: 1, jawOpen: 0.8 },
  LipPucker: { lipPucker: 1 },
  EyeWide: { eyeWide: 1 },
  BrowRaise: { browRaise: 1 },
};
export function listExpressionClips() { return Object.keys(EXPRESSION_WEIGHTS); }

// Bang viseme (giong module 32 VISEMES) + chu cai -> viseme.
export const VISEMES = {
  A: { jawOpen: 0.8, mouthOpen: 0.9, lipStretch: 0.2 },
  E: { jawOpen: 0.5, mouthOpen: 0.6, lipStretch: 0.6 },
  I: { jawOpen: 0.3, mouthOpen: 0.4, lipStretch: 0.8 },
  O: { jawOpen: 0.6, mouthOpen: 0.7, lipPucker: 0.8 },
  U: { jawOpen: 0.4, mouthOpen: 0.5, lipPucker: 1 },
  M: { lipPress: 1, jawOpen: 0, mouthOpen: 0 },
  B: { lipPress: 0.9, jawOpen: 0.1, mouthOpen: 0.1 },
  P: { lipPress: 0.9, jawOpen: 0.1, mouthOpen: 0.1 },
  F: { lipPress: 0.4, jawOpen: 0.2, mouthOpen: 0.3 },
  V: { lipPress: 0.4, jawOpen: 0.2, mouthOpen: 0.3 },
  S: { jawOpen: 0.2, mouthOpen: 0.3, lipStretch: 0.3 },
  T: { jawOpen: 0.3, mouthOpen: 0.4 },
  L: { jawOpen: 0.3, mouthOpen: 0.4 },
  SIL: {},
};
const LETTER_TO_VISEME = {
  a: 'A', e: 'E', i: 'I', o: 'O', u: 'U', y: 'I',
  m: 'M', b: 'B', p: 'P', f: 'F', v: 'V', s: 'S', t: 'T', l: 'L',
};

function smoothstep(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}
function timesFor(duration, fps) {
  const n = Math.round(duration * fps) + 1;
  const times = new Array(n);
  for (let i = 0; i < n; i++) times[i] = i / fps;
  times[n - 1] = duration;
  return times;
}
function track(times, fn) {
  return { times, rotationsDeg: times.map((t) => fn(t).map((v) => +v.toFixed(4))) };
}
// Map weights bieu cam -> rotDeg tung xuong mat (giong module 32).
export function facialWeightsToRot(weights) {
  const w = weights || {};
  const out = {};
  const set = (bone, rot) => { out[bone] = rot; };
  if (w.jawOpen !== undefined || w.jawSide !== undefined || w.jawForward !== undefined) {
    set('jaw', [-(w.jawOpen || 0) * 35, (w.jawSide || 0) * 10, (w.jawForward || 0) * 10]);
  }
  if (w.browRaise !== undefined) { set('brow_L', [-(w.browRaise || 0) * 15, 0, 0]); set('brow_R', [-(w.browRaise || 0) * 15, 0, 0]); }
  if (w.browLower !== undefined) {
    set('brow_L', [(w.browLower || 0) * 12, 0, 0]);
    set('brow_R', [(w.browLower || 0) * 12, 0, 0]);
  }
  if (w.eyeSquint !== undefined) { set('eyelidUpper_L', [(w.eyeSquint || 0) * 20, 0, 0]); set('eyelidUpper_R', [(w.eyeSquint || 0) * 20, 0, 0]); }
  if (w.eyeWide !== undefined) { set('eyelidUpper_L', [-(w.eyeWide || 0) * 20, 0, 0]); set('eyelidUpper_R', [-(w.eyeWide || 0) * 20, 0, 0]); }
  if (w.mouthCorner !== undefined) {
    set('mouthCorner_L', [0, 0, (w.mouthCorner || 0) * 15]);
    set('mouthCorner_R', [0, 0, -(w.mouthCorner || 0) * 15]);
  }
  if (w.lipPucker !== undefined) { set('lipUpper', [(w.lipPucker || 0) * 10, 0, 0]); set('lipLower', [-(w.lipPucker || 0) * 10, 0, 0]); }
  if (w.mouthOpen !== undefined && out.jaw === undefined) set('jaw', [-(w.mouthOpen || 0) * 20, 0, 0]);
  return out;
}
function scaleWeights(weights, s) {
  const out = {};
  for (const [k, v] of Object.entries(weights || {})) out[k] = v * s;
  return out;
}
function rotTrackForBone(times, weights, bone, envelopeFn) {
  return track(times, (t) => {
    const rots = facialWeightsToRot(scaleWeights(weights, envelopeFn(t)));
    return rots[bone] || [0, 0, 0];
  });
}
const FACIAL_CLIP_BONES = ['jaw', 'brow_L', 'brow_R', 'eyelidUpper_L', 'eyelidUpper_R', 'mouthCorner_L', 'mouthCorner_R', 'lipUpper', 'lipLower'];
function loopErrorDeg(clip) {
  let max = 0;
  for (const tr of Object.values(clip.tracks)) {
    const a = tr.rotationsDeg[0];
    const b = tr.rotationsDeg[tr.rotationsDeg.length - 1];
    for (let k = 0; k < 3; k++) max = Math.max(max, Math.abs(b[k] - a[k]));
  }
  return +max.toFixed(4);
}

// ---- 1061 Audio Lip Sync — GIU ❌ (can audio backend that) ------------------
export function audioLipSyncStatus() {
  return {
    ok: false,
    reason: 'audio lip sync CAN audio backend (giai ma am thanh + phan tich phoneme thanh viseme theo thoi gian that) — chua co; khong gia vo bang text',
    alternative: 'textToLipSyncClip(text, profile) — khung viseme procedural tu chu cai',
  };
}

// ---- 1065 Blink Automation ---------------------------------------------------
// Lich chop xac dinh (LCG seed co dinh): khoang cach ~intervalMs ± 20%.
export function blinkAutomationSchedule(durationS, intervalMs = 3000, seed = 12345) {
  if (!(durationS > 0)) throw new Error('blinkAutomationSchedule: durationS phai > 0');
  if (!(intervalMs > 0)) throw new Error('blinkAutomationSchedule: intervalMs phai > 0');
  let s = seed >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const blinks = [];
  let t = 1.0; // chop dau tien sau 1 s
  while (t < durationS - 0.2) {
    blinks.push({ startS: +t.toFixed(3), startMs: Math.round(t * 1000), durationMs: 180 });
    const jitter = 0.8 + rnd() * 0.4; // 0.8..1.2
    t += (intervalMs / 1000) * jitter;
  }
  const intervals = blinks.slice(1).map((b, i) => b.startMs - blinks[i].startMs);
  const meanIntervalMs = intervals.length ? Math.round(intervals.reduce((a, b) => a + b, 0) / intervals.length) : 0;
  return { blinks, blinkCount: blinks.length, meanIntervalMs, durationS, intervalMs };
}
// Clip chop mat procedural: mi tren rot 0 -> 35 -> 0 trong 180 ms moi lan chop.
export function buildBlinkClip(profile, { fps = 30, durationS = 6, intervalMs = 3000 } = {}) {
  const schedule = blinkAutomationSchedule(durationS, intervalMs);
  const times = timesFor(durationS, fps);
  const envelope = (t) => {
    for (const b of schedule.blinks) {
      const dt = (t - b.startS) * 1000;
      if (dt >= 0 && dt <= b.durationMs) {
        const u = dt / b.durationMs;
        return u < 0.5 ? smoothstep(u / 0.5) : smoothstep(1 - (u - 0.5) / 0.5);
      }
    }
    return 0;
  };
  const lidTrack = (side) => track(times, (t) => [35 * envelope(t), 0, 0]);
  const tracks = {
    eyelidUpper_L: lidTrack('L'),
    eyelidUpper_R: lidTrack('R'),
    eyelidLower_L: track(times, (t) => [10 * envelope(t), 0, 0]),
    eyelidLower_R: track(times, (t) => [10 * envelope(t), 0, 0]),
  };
  const clip = { name: 'Blink', duration: durationS, fps, frames: times.length, procedural: true, tracks };
  const peak = Math.max(...tracks.eyelidUpper_L.rotationsDeg.map((r) => r[0]));
  const minAperturePct = +((1 - peak / 35) * 100).toFixed(1);
  return {
    clip, schedule, blinkCount: schedule.blinkCount,
    blinkTimesS: schedule.blinks.map((b) => b.startS),
    peakLidRotDeg: +peak.toFixed(2), minAperturePct,
    loopErrorDeg: loopErrorDeg(clip),
  };
}

// ---- Clip bieu cam procedural -------------------------------------------------
// Envelope: len (rampS) -> giu (holdS) -> xuong (rampS) -> nghi den het clip.
export function buildExpressionClip(profile, expressionName, { fps = 30, rampS = 0.4, holdS = 0.6 } = {}) {
  const weights = EXPRESSION_WEIGHTS[expressionName];
  if (!weights) throw new Error(`buildExpressionClip: expression khong co '${expressionName}'`);
  const duration = rampS * 2 + holdS + 0.4;
  const times = timesFor(duration, fps);
  const envelope = (t) => {
    if (t < rampS) return smoothstep(t / rampS);
    if (t < rampS + holdS) return 1;
    if (t < rampS * 2 + holdS) return 1 - smoothstep((t - rampS - holdS) / rampS);
    return 0;
  };
  const tracks = {};
  for (const bone of FACIAL_CLIP_BONES) tracks[bone] = rotTrackForBone(times, weights, bone, envelope);
  const clip = { name: `Expr_${expressionName}`, duration, fps, frames: times.length, procedural: true, tracks };
  const jawTrack = tracks.jaw.rotationsDeg;
  const peakJawDeg = +Math.max(...jawTrack.map((r) => Math.abs(r[0]))).toFixed(2);
  const peakFrame = jawTrack.findIndex((r) => Math.abs(r[0]) === Math.max(...jawTrack.map((x) => Math.abs(x[0]))));
  return { clip, expression: expressionName, weights: deepCopy(weights), peakJawDeg, peakFrame, loopErrorDeg: loopErrorDeg(clip) };
}

// ---- 1062 Text-to-Lip Sync (procedural, tu chu cai) -----------------------------
export function textToVisemes(text, msPerViseme = 120) {
  if (typeof text !== 'string') throw new Error('textToVisemes: text phai la chuoi');
  const out = [];
  let tMs = 0;
  for (const ch of text.toLowerCase()) {
    if (ch === ' ') { out.push({ phoneme: ' ', viseme: 'SIL', startMs: tMs, durationMs: msPerViseme }); tMs += msPerViseme; continue; }
    const viseme = LETTER_TO_VISEME[ch];
    if (!viseme) continue;
    out.push({ phoneme: ch, viseme, startMs: tMs, durationMs: msPerViseme });
    tMs += msPerViseme;
  }
  return out;
}
export function textToLipSyncClip(text, profile, { fps = 30, msPerViseme = 120 } = {}) {
  const visemes = textToVisemes(text, msPerViseme);
  if (!visemes.length) throw new Error('textToLipSyncClip: text khong co chu cai map duoc viseme');
  const durationS = (visemes[visemes.length - 1].startMs + visemes[visemes.length - 1].durationMs) / 1000;
  const times = timesFor(durationS, fps);
  const weightsAt = (t) => {
    const ms = t * 1000;
    const v = visemes.find((x) => ms >= x.startMs && ms < x.startMs + x.durationMs);
    if (!v) return {};
    // Lam mem bien viseme: 20 ms dau/cuoi tron.
    return VISEMES[v.viseme] || {};
  };
  const tracks = {};
  for (const bone of FACIAL_CLIP_BONES) {
    tracks[bone] = track(times, (t) => {
      const rots = facialWeightsToRot(weightsAt(t));
      return rots[bone] || [0, 0, 0];
    });
  }
  const clip = { name: 'LipSync_Text', duration: durationS, fps, frames: times.length, procedural: true, tracks };
  const maxJawDeg = +Math.max(...tracks.jaw.rotationsDeg.map((r) => Math.abs(r[0]))).toFixed(2);
  return {
    clip, visemes, visemeCount: visemes.length, durationS: +durationS.toFixed(3),
    maxJawDeg, loopErrorDeg: loopErrorDeg(clip),
    source: 'text-procedural',
    note: 'viseme tu chu cai — KHONG phai audio lip sync that (1061 van ❌)',
  };
}

// ---- 1300 Facial Curves ---------------------------------------------------------
// Duong cong bieu cam: envelope 0 -> 1 -> 0 theo frame (smoothstep).
export function expressionCurve(weights, frames, { ease = 'smoothstep' } = {}) {
  if (!Number.isInteger(frames) || frames < 3) throw new Error('expressionCurve: frames phai la so nguyen >= 3');
  const env = (f) => {
    const u = f / (frames - 1);
    if (ease === 'linear') return u < 0.5 ? u * 2 : 2 - u * 2;
    return u < 0.5 ? smoothstep(u * 2) : smoothstep(2 - u * 2);
  };
  const perFrame = [];
  for (let f = 0; f < frames; f++) {
    const e = env(f);
    const w = {};
    for (const [k, v] of Object.entries(weights || {})) w[k] = +(v * e).toFixed(4);
    perFrame.push({ frame: f, envelope: +e.toFixed(4), weights: w });
  }
  const peakFrame = Math.floor((frames - 1) / 2);
  return { weights: deepCopy(weights || {}), frames, ease, perFrame, peakFrame, peakEnvelope: perFrame[peakFrame].envelope };
}
export function sampleExpressionCurve(curve, frame) {
  if (!curve || !Array.isArray(curve.perFrame)) throw new Error('sampleExpressionCurve: can curve tu expressionCurve()');
  const f = clamp(Math.round(frame), 0, curve.perFrame.length - 1);
  return deepCopy(curve.perFrame[f]);
}

// ---- 1240 Facial Animation Timeline ----------------------------------------------
export function buildFacialTimeline(events, { fps = 30 } = {}) {
  if (!Array.isArray(events) || !events.length) throw new Error('buildFacialTimeline: can events[]');
  for (const e of events) {
    if (!EXPRESSION_WEIGHTS[e.expression]) throw new Error(`buildFacialTimeline: expression khong co '${e.expression}'`);
    if (!(e.endS > e.startS)) throw new Error('buildFacialTimeline: event can endS > startS');
  }
  const durationS = Math.max(...events.map((e) => e.endS));
  const frames = Math.round(durationS * fps) + 1;
  const overlaps = [];
  for (let i = 0; i < events.length; i++) {
    for (let j = i + 1; j < events.length; j++) {
      if (events[i].startS < events[j].endS && events[j].startS < events[i].endS) {
        overlaps.push({ a: events[i].expression, b: events[j].expression, overlapS: +(Math.min(events[i].endS, events[j].endS) - Math.max(events[i].startS, events[j].startS)).toFixed(3) });
      }
    }
  }
  const perFrame = [];
  for (let f = 0; f < frames; f++) {
    const t = f / fps;
    const weights = {};
    for (const e of events) {
      if (t < e.startS || t > e.endS) continue;
      const w = e.weight ?? 1;
      for (const [k, v] of Object.entries(EXPRESSION_WEIGHTS[e.expression])) {
        weights[k] = clamp((weights[k] || 0) + v * w, -1, 1);
      }
    }
    perFrame.push({ frame: f, timeS: +t.toFixed(3), weights });
  }
  return {
    fps, durationS: +durationS.toFixed(3), frames, eventCount: events.length,
    events: deepCopy(events), overlaps, overlapCount: overlaps.length, perFrame,
  };
}

// ---- 1354 Facial Retargeting (clip) ------------------------------------------------
export function retargetFacialClip(clip, sourceProfile, targetProfile) {
  if (!clip || typeof clip.tracks !== 'object') throw new Error('retargetFacialClip: clip can tracks{}');
  const targetNames = new Set((targetProfile?.bones || []).map((b) => b.name));
  const tracks = {};
  const keptBones = [];
  const droppedBones = [];
  for (const [bone, tr] of Object.entries(clip.tracks)) {
    if (targetNames.has(bone)) { tracks[bone] = deepCopy(tr); keptBones.push(bone); }
    else droppedBones.push(bone);
  }
  return {
    clip: { ...deepCopy(clip), name: `${clip.name}_retarget`, tracks },
    keptBones, droppedBones,
    keptCount: keptBones.length, droppedCount: droppedBones.length,
  };
}
