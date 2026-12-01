// 51-ground-contact.js — RIGA 2.2 (nhóm B)
// Ground-contact solver cho clip di chuyển (Walk/Run/Gallop/WalkQuadruped).
// ES module thuần: không DOM, không import three, không import module khác,
// không mutate input. FK + IK 2-bone giải tích tự chứa trong file.
//
// VẤN ĐỀ ĐO ĐƯỢC (clip Walk humanoid 1.8 m, module 13):
//   - Bàn chân quét đất 0.21–0.26 m/bước trong lúc ở sát đất (y ≤ min+0.02),
//     vì clip đi tại chỗ: bàn chân vẽ cung tròn quanh hông với vận tốc tương
//     đối ~2 m/s trong khi thân không tiến — không có vận tốc root nào giữ
//     chân đứng yên được (cần ±2.2 m/s rồi đảo chiều).
//   - Chân human dài 0.84 m, khớp hông cao 0.87 m: chân chỉ vừa chạm đất khi
//     thẳng đứng; nghiêng 19° đã cần hông hạ 0.05 m. Clip gốc vung chân
//     ±28° — vượt tầm với khi bàn chân ở mặt đất.
// CÁCH SỬA (solver này):
//   1. Root motion: hông tiến đều theo +Z với v = 4a/D (a = độ vươn plant,
//      D = chu kỳ clip) — nhân vật đi thật, không đi tại chỗ nữa.
//   2. Stance = nửa chu kỳ từ heel-strike (upper rx cực tiểu) tới toe-off
//      (upper rx cực đại); trong stance, IK 2-bone giải tích (mặt phẳng
//      Y–Z, gối hướng +Z) giữ cổ chân đúng plant (X/Z/Y cố định), bàn chân
//      giữ phẳng (world rx ≈ 0). Clip có pha bay thật (Run/Gallop: cả 2 chân
//      cùng cao hơn contactY + 0.15 m trong > 10% số frame) thì stance =
//      cửa sổ bàn chân ở sát đất (y ≤ contactY + eps) để giữ pha bay.
//   3. Hông hạ theo nhu cầu tầm với (tối đa maxHipDrop, mặc định 0.05 m),
//      làm mượt 3 frame; góc vung chân lúc swing scale về θmax (tầm với)
//      để bàn chân đáp đúng plant; gối gập thêm lúc swing để bù độ hạ hông
//      (không thì bàn chân swing chìm dưới đất theo hông).
// GIỚI HẠN (thật):
//   - Clip ra là clip DI CHUYỂN (hips Z tiến v·D mỗi chu kỳ): vòng lặp chỉ
//     khớp về xoay (< 2°), vị trí root phải wrap (trừ v·D mỗi chu kỳ) khi
//     phát lặp — game logic tự làm.
//   - Bước tối đa bị giới hạn bởi độ dài chân + maxHipDrop: Walk human
//     1.8 m cho bước ~0.55 m (v ~0.9 m/s); Run cũng bị kẹp về bước đó nên
//     trông như chạy chậm (jog) — hình học chân không cho bước dài hơn
//     nếu không hạ hông sâu hơn maxHipDrop.
//   - IK chỉ xoay quanh X (mặt phẳng Y–Z): bỏ qua lắc hông ry/rz nhỏ và
//     độ xòe X của chân bò sát (sai số ~mm, đo lại bằng FK sau khi giải).
//   - Profile phải có bàn chân rest ở mặt đất: quadruped chưa fix rest
//     (chân sau −0.05 m) thì chạy fixQuadrupedRest (module 52) TRƯỚC.

const D2R = Math.PI / 180;
const RAD = 180 / Math.PI;

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function clone(v) { return JSON.parse(JSON.stringify(v)); }
function len(a) { return Math.hypot(a[0], a[1], a[2]); }
function wrapDeg(a) { return ((a + 180) % 360 + 360) % 360 - 180; }
function lerpAngleDeg(a, b, t) { const d = ((b - a + 540) % 360) - 180; return a + d * t; }

// ---- Ma trận 3x3 ----
function matMul(A, B) {
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) C[i][j] += A[i][k] * B[k][j];
  return C;
}
function matVec(M, v) {
  return [
    M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
    M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
    M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2],
  ];
}
function matT(M) { return [[M[0][0], M[1][0], M[2][0]], [M[0][1], M[1][1], M[2][1]], [M[0][2], M[1][2], M[2][2]]]; }
function eulerMatXYZ([rx, ry, rz]) {
  const cx = Math.cos(rx * D2R), sx = Math.sin(rx * D2R);
  const cy = Math.cos(ry * D2R), sy = Math.sin(ry * D2R);
  const cz = Math.cos(rz * D2R), sz = Math.sin(rz * D2R);
  const Rx = [[1, 0, 0], [0, cx, -sx], [0, sx, cx]];
  const Ry = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]];
  const Rz = [[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]];
  return matMul(matMul(Rx, Ry), Rz);
}
function norm3(v) { const l = len(v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }

// rx (độ) sao cho Rx(rx) xoay hướng nghỉ r0 về hướng v (trong mặt phẳng Y–Z).
function rxForDirection(r0, v) {
  return wrapDeg(Math.atan2(v[2], v[1]) * RAD - Math.atan2(r0[2], r0[1]) * RAD);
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
// FK 1 frame: Map bone -> {pos, R}.
function fkFrame(profile, clip, i) {
  const bones = sortedBones(profile);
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
  return world;
}
export function fkPositions(clip, profile, boneName) {
  const n = frameCount(clip);
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    const w = fkFrame(profile, clip, i);
    const e = w.get(boneName);
    out[i] = e ? e.pos : null;
  }
  return out;
}
// Vị trí rest (xoay 0) của 1 xương = cộng dồn pos dọc chuỗi parent.
export function restPositionOf(profile, boneName) {
  const byName = new Map((profile.bones || []).map((b) => [b.name, b]));
  if (!byName.has(boneName)) throw new Error(`restPositionOf: profile không có xương '${boneName}'.`);
  const chain = [];
  let cur = boneName;
  const seen = new Set();
  while (cur && byName.has(cur) && !seen.has(cur)) {
    seen.add(cur);
    chain.unshift(byName.get(cur));
    cur = byName.get(cur).parent;
  }
  const p = [0, 0, 0];
  for (const b of chain) { p[0] += b.pos[0]; p[1] += b.pos[1]; p[2] += b.pos[2]; }
  return p;
}

// Chuỗi chân từ profile.ikChains (leg_*) hoặc fallback theo tên.
export function legChains(profile) {
  const chains = [];
  const bones = new Set((profile.bones || []).map((b) => b.name));
  const byName = new Map((profile.bones || []).map((b) => [b.name, b]));
  const ik = profile.ikChains || {};
  for (const [id, ch] of Object.entries(ik)) {
    if (!/leg/i.test(id) || !ch || typeof ch !== 'object') continue;
    const upper = ch.mid;
    if (!upper || !bones.has(upper)) continue;
    chains.push({ id, upper, lower: ch.end || null, foot: ch.effector || null, root: ch.root || null });
  }
  if (chains.length) return chains;
  for (const b of profile.bones || []) {
    const m = /^(front|hind)?[Uu]pperLeg_(.+)$/.exec(b.name);
    if (!m) continue;
    const s = m[2];
    const prefix = m[1] ? m[1] : '';
    chains.push({
      id: `leg_${s}`, upper: b.name,
      lower: bones.has(prefix ? `${prefix}LowerLeg_${s}` : `lowerLeg_${s}`) ? (prefix ? `${prefix}LowerLeg_${s}` : `lowerLeg_${s}`) : null,
      foot: bones.has(prefix ? `${prefix}Foot_${s}` : `foot_${s}`) ? (prefix ? `${prefix}Foot_${s}` : `foot_${s}`) : null,
      root: byName.get(b.name)?.parent || null,
    });
  }
  return chains;
}

// contactY mỗi chân = max(groundY, rest ankle Y) — chân rest chìm dưới đất
// (quadruped chưa fix) thì plant ở mặt đất, không chìm theo.
function contactYOf(profile, chain, groundY) {
  if (!chain.foot) return groundY;
  return Math.max(groundY, restPositionOf(profile, chain.foot)[1]);
}

// Có pha bay thật không: frame mà MỌI chân đều cao hơn contactY + 0.15 m.
// Ngưỡng 0.15 m để Walk kiểu "diễu hành" (2 chân cùng nhấc ~0.1 m lúc
// đổi chân) không bị nhận nhầm là bay — chỉ Run/Gallop mới có pha bay.
export function detectFlightPhase(clip, profile, opts = {}) {
  const groundY = opts.groundY ?? 0;
  const chains = legChains(profile).filter((c) => c.foot && clip.tracks[c.foot]);
  if (!chains.length) return { hasFlight: false, flightFrames: 0, totalFrames: frameCount(clip), flightRatio: 0 };
  const n = frameCount(clip);
  const posByFoot = chains.map((c) => fkPositions(clip, profile, c.foot));
  let flightFrames = 0;
  for (let i = 0; i < n; i++) {
    const allHigh = chains.every((c, k) => {
      const p = posByFoot[k][i];
      return p && p[1] > contactYOf(profile, c, groundY) + 0.15;
    });
    if (allHigh) flightFrames += 1;
  }
  return {
    hasFlight: flightFrames > 0.1 * n, flightFrames, totalFrames: n,
    flightRatio: +(flightFrames / Math.max(n, 1)).toFixed(3),
  };
}

// Cửa sổ stance mỗi chân, dạng CHỈ SỐ FRAME (vòng tròn):
// {foot, upper, lower, startFrame, endFrame, mode, contactY, startTime, endTime}
// endFrame có thể >= n (cửa sổ quấn qua cuối chu kỳ); startFrame luôn trong [0,n).
// - phase: heel-strike = frame upper rx cực tiểu, toe-off = cực đại.
// - height: chạy frame y ≤ contactY + eps (giữ pha bay cho Run/Gallop).
export function detectStanceWindows(clip, profile, opts = {}) {
  const groundY = opts.groundY ?? 0;
  const eps = opts.contactEps ?? 0.02;
  const n = frameCount(clip);
  const duration = clip.duration;
  const times = clip.tracks[Object.keys(clip.tracks)[0]].times;
  const chains = legChains(profile).filter((c) => c.foot && clip.tracks[c.foot]);
  const flight = detectFlightPhase(clip, profile, { groundY });
  const out = [];
  for (const ch of chains) {
    const footPos = fkPositions(clip, profile, ch.foot);
    const cY = contactYOf(profile, ch, groundY);
    if (!flight.hasFlight && ch.upper && clip.tracks[ch.upper]) {
      const rx = clip.tracks[ch.upper].rotationsDeg.map((r) => r[0]);
      let iMin = 0; let iMax = 0;
      rx.forEach((v, i) => { if (v < rx[iMin]) iMin = i; if (v > rx[iMax]) iMax = i; });
      const amp = rx[iMax] - rx[iMin];
      if (amp > 10) {
        const end = iMax >= iMin ? iMax + 1 : iMax + n + 1; // endFrame độc quyền: gồm cả frame toe-off
        out.push({
          foot: ch.foot, upper: ch.upper, lower: ch.lower,
          startFrame: iMin, endFrame: end, mode: 'phase', contactY: cY,
          startTime: times[iMin], endTime: times[iMax % n] + (iMax < iMin ? duration : 0),
        });
        continue;
      }
    }
    const low = footPos.map((p) => p && p[1] <= cY + eps);
    const runs = [];
    let start = -1;
    for (let i = 0; i <= n; i++) {
      const v = i < n ? low[i] : false;
      if (v && start < 0) start = i;
      if (!v && start >= 0) { runs.push([start, i]); start = -1; }
    }
    // Gộp chạy cuối + đầu chu kỳ (clip lặp): chạy [a,n) + [0,b) -> [a, b+n).
    if (runs.length > 1 && low[0] && low[n - 1]) {
      const first = runs.shift();
      const last = runs.pop();
      runs.push([last[0], first[1] + n]);
    }
    for (const [a, b] of runs) {
      out.push({
        foot: ch.foot, upper: ch.upper, lower: ch.lower,
        startFrame: a, endFrame: b, mode: 'height', contactY: cY,
        startTime: times[a % n], endTime: times[(b - 1) % n] + (b > n ? duration : 0),
      });
    }
  }
  return { windows: out, flight };
}

// Root travel của clip (hips Z cuối − đầu) — dùng để trừ khi đo cửa sổ quấn.
function rootTravelOf(clip) {
  const tr = clip.tracks.hips;
  if (!tr || !tr.positions || tr.positions.length < 2) return 0;
  return tr.positions[tr.positions.length - 1][2] - tr.positions[0][2];
}

// ---- Đo foot slide ----
// Slide mỗi cửa sổ stance = span XZ lớn nhất giữa 2 frame bất kỳ trong cửa
// sổ + tổng quãng đường XZ (path). opts.windows: dùng cửa sổ cho sẵn (đo
// clip đã giải bằng đúng cửa sổ của clip gốc); không có thì tự phát hiện.
export function measureFootSlide(clip, profile, opts = {}) {
  const groundY = opts.groundY ?? 0;
  const n = frameCount(clip);
  const { windows } = opts.windows
    ? { windows: opts.windows }
    : detectStanceWindows(clip, profile, opts);
  const rootTravel = rootTravelOf(clip);
  const byFoot = {};
  for (const w of windows) {
    const pos = fkPositions(clip, profile, w.foot);
    const idx = [];
    for (let k = w.startFrame; k < w.endFrame; k++) idx.push(k % n);
    let span = 0; let path = 0;
    let minY = Infinity;
    const adj = idx.map((i, k) => {
      const p = pos[i];
      // Frame quấn (k >= n - startFrame) thuộc chu kỳ SAU: vị trí world của
      // nó đã tiến thêm 1 root travel — CỘNG root travel để so trong cùng
      // 1 chu kỳ với phần đầu cửa sổ.
      const wrapped = (w.startFrame + k) >= n;
      return [p[0], p[1], p[2] + (wrapped ? rootTravel : 0)];
    });
    for (let a = 0; a < adj.length; a++) {
      minY = Math.min(minY, adj[a][1]);
      for (let b = a + 1; b < adj.length; b++) {
        span = Math.max(span, Math.hypot(adj[a][0] - adj[b][0], adj[a][2] - adj[b][2]));
      }
      if (a > 0) path += Math.hypot(adj[a][0] - adj[a - 1][0], adj[a][2] - adj[a - 1][2]);
    }
    const entry = {
      foot: w.foot, mode: w.mode, startTime: +w.startTime.toFixed(3), endTime: +w.endTime.toFixed(3),
      frames: idx.length, spanM: +span.toFixed(4), pathM: +path.toFixed(4),
      minY: minY === Infinity ? null : +minY.toFixed(4), contactY: +w.contactY.toFixed(4),
    };
    (byFoot[w.foot] = byFoot[w.foot] || []).push(entry);
  }
  let maxSpan = 0; let maxPath = 0;
  for (const list of Object.values(byFoot)) {
    for (const e of list) { maxSpan = Math.max(maxSpan, e.spanM); maxPath = Math.max(maxPath, e.pathM); }
  }
  return { feet: byFoot, maxSpanM: +maxSpan.toFixed(4), maxPathM: +maxPath.toFixed(4), windows: windows.length };
}

// ---- IK 2-bone mặt phẳng Y–Z ----
// H: khớp hông (world), T: cổ chân đích (world), L1/L2: độ dài đoạn trong
// mặt phẳng Y–Z, Rparent: ma trận world của cha đoạn trên,
// r0Upper/r0Lower: hướng nghỉ của đoạn (unit, local).
function solveTwoBoneYZ(H, T, L1, L2, Rparent, r0Upper, r0Lower) {
  const dy = T[1] - H[1];
  const dz = T[2] - H[2];
  let d = Math.hypot(dy, dz);
  const dMax = 0.995 * (L1 + L2);
  const dMin = Math.abs(L1 - L2) + 0.001;
  const clamped = d > dMax || d < dMin;
  d = clamp(d, dMin, dMax);
  const u = [dz / d, dy / d]; // [uz, uy] — hướng H->T trong (z,y)
  const cosA = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
  const alpha = Math.acos(cosA);
  const p = [-u[1], u[0]]; // vuông góc hướng +Z (về trước)
  const dirU = [u[0] * Math.cos(alpha) + p[0] * Math.sin(alpha), u[1] * Math.cos(alpha) + p[1] * Math.sin(alpha)];
  const Kz = H[2] + L1 * dirU[0];
  const Ky = H[1] + L1 * dirU[1];
  const dirL = [T[2] - Kz, T[1] - Ky];
  const lL = Math.hypot(dirL[0], dirL[1]) || 1;
  dirL[0] /= lL; dirL[1] /= lL;
  const toParent = (dirZY) => matVec(matT(Rparent), [0, dirZY[1], dirZY[0]]);
  const vU = toParent(dirU);
  const vL = toParent(dirL);
  const rxU = rxForDirection(r0Upper, vU);
  // vL đổi sang frame của đoạn trên: Rx(−rxU) · vL.
  const c = Math.cos(-rxU * D2R); const s = Math.sin(-rxU * D2R);
  const vL2 = [vL[0], vL[1] * c - vL[2] * s, vL[1] * s + vL[2] * c];
  const rxL = rxForDirection(r0Lower, vL2);
  return { rxUpperDeg: rxU, rxLowerDeg: rxL, clamped, reachM: d };
}

// ---- Solver chính ----
export function solveGroundContact(clip, profile, opts = {}) {
  if (!clip || !clip.tracks) throw new Error('solveGroundContact: cần 1 clip thuần.');
  if (!profile || !Array.isArray(profile.bones)) throw new Error('solveGroundContact: cần 1 profile hợp lệ.');
  const groundY = opts.groundY ?? 0;
  const maxHipDrop = opts.maxHipDrop ?? 0.05;
  const blendFrames = opts.blendFrames ?? 2;
  const liftRampFrames = opts.liftRampFrames ?? 4;
  const rootMotion = opts.rootMotion !== false;
  const duration = clip.duration;
  const fps = clip.fps ?? 30;
  const n = frameCount(clip);
  const times = clip.tracks[Object.keys(clip.tracks)[0]].times;
  const byName = new Map(profile.bones.map((b) => [b.name, b]));
  const chains = legChains(profile).filter((c) => c.foot && clip.tracks[c.foot] && c.upper && clip.tracks[c.upper] && c.lower && clip.tracks[c.lower]);
  if (!chains.length) throw new Error('solveGroundContact: không tìm thấy chuỗi chân nào (cần ikChains leg_* + track upper/lower/foot).');
  const before = measureFootSlide(clip, profile, { groundY });
  const { windows, flight } = detectStanceWindows(clip, profile, { groundY });

  // 1) Tầm với + góc vung tối đa.
  const reach = {};
  let thetaMaxDeg = 90;
  for (const ch of chains) {
    const offU = byName.get(ch.lower).pos;
    const offL = byName.get(ch.foot).pos;
    const L1 = Math.hypot(offU[1], offU[2]);
    const L2 = Math.hypot(offL[1], offL[2]);
    const R = 0.995 * (L1 + L2);
    const hipJointRestY = restPositionOf(profile, ch.upper)[1];
    const cY = contactYOf(profile, ch, groundY);
    const cosT = clamp((hipJointRestY - cY - maxHipDrop) / R, -1, 1);
    const theta = Math.acos(cosT) * RAD;
    thetaMaxDeg = Math.min(thetaMaxDeg, theta);
    // Dấu gập gối của chuỗi (theo clip): để gập thêm lúc swing cùng dấu.
    const lowerVals = clip.tracks[ch.lower].rotationsDeg.map((r) => r[0]);
    const kneeSign = lowerVals.reduce((s, v) => s + v, 0) / Math.max(lowerVals.length, 1) >= 0 ? 1 : -1;
    // Độ lệch Z của khớp hông chuỗi này so với gốc hips (rest): chân trước
    // quadruped ở z +0.37, chân sau ở −0.53 — plant phải tính từ KHỚP HÔNG
    // của từng chân, không phải từ gốc hips (sai tới 0.8 m nếu không).
    const jointZOffset = restPositionOf(profile, ch.upper)[2] - restPositionOf(profile, 'hips')[2];
    reach[ch.foot] = {
      L1, L2, R, hipJointRestY, contactY: cY, aMax: R * Math.sin(theta * D2R),
      r0Upper: norm3(offU), r0Lower: norm3(offL), kneeSign, jointZOffset,
      kneeMaxAbs: Math.max(Math.abs(byName.get(ch.lower).minDeg ?? 120), Math.abs(byName.get(ch.lower).maxDeg ?? 120)),
    };
  }
  let thetaOrigDeg = 0;
  for (const ch of chains) {
    for (const r of clip.tracks[ch.upper].rotationsDeg) thetaOrigDeg = Math.max(thetaOrigDeg, Math.abs(r[0]));
  }
  const swingScale = thetaOrigDeg > 1e-9 ? clamp(thetaMaxDeg / thetaOrigDeg, 0.15, 1) : 1;
  const plantOffset = Math.min(...chains.map((c) => reach[c.foot].aMax));
  const stepLengthM = 2 * plantOffset;
  const rootSpeed = rootMotion ? stepLengthM / (duration / 2) : 0;

  // Plant X mỗi chân = X cổ chân gốc tại heel-strike.
  const plantX = {};
  for (const ch of chains) {
    const wins = windows.filter((w) => w.foot === ch.foot);
    const footPos = fkPositions(clip, profile, ch.foot);
    plantX[ch.foot] = wins.length ? (footPos[wins[0].startFrame % n]?.[0] ?? 0) : 0;
  }

  const out = clone(clip);
  out.name = `${clip.name || 'clip'}_grounded`;
  out.procedural = true;

  const hipsTrack = clip.tracks.hips;
  const hipsYOrig = hipsTrack && hipsTrack.positions
    ? hipsTrack.positions.map((p) => p[1])
    : times.map(() => restPositionOf(profile, 'hips')[1]);
  const hipsXOrig = hipsTrack && hipsTrack.positions ? hipsTrack.positions.map((p) => p[0]) : times.map(() => 0);
  const hipsZOrig = hipsTrack && hipsTrack.positions ? hipsTrack.positions.map((p) => p[2]) : times.map(() => 0);
  const hipsRestY = restPositionOf(profile, 'hips')[1];

  // FK gốc từng frame (để lấy vị trí khớp hông + frame cha, trước khi dời hông).
  const fkOrig = [];
  for (let i = 0; i < n; i++) fkOrig.push(fkFrame(profile, clip, i));

  // Stance tại frame i (theo THỜI GIAN vòng tròn, không theo chỉ số frame —
  // chỉ số frame sai 1 frame ở biên chu kỳ vì frame cuối trùng frame đầu).
  // Tìm lần xuất hiện [s,e] = [startTime,endTime] + k·D chứa t (kể cả blend):
  //   t trong [s,e]            -> stance, weight 1
  //   t trong [s−blendT, s)   -> blend vào (weight ramp 0→1), hsTime = s
  //   t trong (e, e+blendT]   -> blend ra (weight ramp 1→0), hsTime = s
  // hsTime có thể âm (cửa sổ bắt đầu ở chu kỳ trước) hoặc > D.
  const stanceAt = (foot, i) => {
    const t = times[i];
    const blendT = blendFrames / fps;
    const wins = windows.filter((w) => w.foot === foot);
    for (const w of wins) {
      const k0 = Math.round((t - w.startTime) / duration);
      for (const k of [k0 - 1, k0, k0 + 1]) {
        const s = w.startTime + k * duration;
        const e = w.endTime + k * duration;
        if (t >= s - 1e-9 && t <= e + 1e-9) return { window: w, hsTime: s, weight: 1 };
        if (t >= s - blendT && t < s) return { window: w, hsTime: s, weight: (t - (s - blendT)) / blendT, blending: true };
        if (t > e && t <= e + blendT) return { window: w, hsTime: s, weight: 1 - (t - e) / blendT, blending: true };
      }
    }
    return null;
  };

  // Lượt 1: hips Y yêu cầu (min theo mọi chân stance), rồi làm mượt.
  const hipsYReq = [...hipsYOrig];
  for (let i = 0; i < n; i++) {
    let cap = Infinity;
    for (const ch of chains) {
      const st = stanceAt(ch.foot, i);
      if (!st || st.weight <= 0) continue;
      const r = reach[ch.foot];
      const plantZ = rootSpeed * st.hsTime + reach[ch.foot].jointZOffset + plantOffset;
      const w0 = fkOrig[i];
      const upperPos = w0.get(ch.upper).pos;
      const hipsZ = hipsZOrig[i] + rootSpeed * times[i];
      const dz = plantZ - (hipsZ + (upperPos[2] - hipsZOrig[i]));
      const under = r.R * r.R - dz * dz;
      if (under < 0) continue;
      const hipJointMaxY = r.contactY + Math.sqrt(under);
      const offY = upperPos[1] - hipsYOrig[i];
      // Yêu cầu hông theo trọng số stance: frame blend (weight nhỏ, bàn
      // chân chưa khóa) không cần hạ hông sâu bằng frame stance đầy đủ —
      // nếu không hông bị hạ thừa ~2,5 cm ở biên cửa sổ.
      const capW = hipsYOrig[i] - (hipsYOrig[i] - (hipJointMaxY - offY)) * st.weight;
      cap = Math.min(cap, capW);
    }
    if (Number.isFinite(cap)) hipsYReq[i] = Math.min(hipsYOrig[i], cap);
  }
  // Làm mượt vòng tròn trên (n−1) frame độc nhất — frame cuối (t=D) trùng
  // frame đầu (t=0) nên phải bằng nhau, nếu không vòng lặp lệch (IK ở 2 đầu
  // khác nhau). Sau đó kẹp lại theo yêu cầu từng frame (không để làm mượt
  // đẩy hông cao hơn mức với tới của frame đó).
  const m = n - 1;
  const hipsYNew = new Array(n);
  if (m >= 2) {
    for (let i = 0; i < m; i++) {
      hipsYNew[i] = (hipsYReq[(i - 1 + m) % m] + hipsYReq[i] + hipsYReq[(i + 1) % m]) / 3;
    }
    hipsYNew[n - 1] = hipsYNew[0];
  } else {
    for (let i = 0; i < n; i++) hipsYNew[i] = hipsYReq[i];
  }
  for (let i = 0; i < n; i++) hipsYNew[i] = Math.min(hipsYNew[i], hipsYReq[i]);
  const hipDropMaxM = Math.max(...hipsYOrig.map((y, i) => y - hipsYNew[i]), 0);

  // Lượt 2: IK từng frame (dùng hips Y mới + root motion Z).
  let clampedFrames = 0;
  const ikPerFoot = new Map();
  for (const ch of chains) ikPerFoot.set(ch.foot, new Array(n).fill(null));
  for (let i = 0; i < n; i++) {
    const t = times[i];
    const w0 = fkOrig[i];
    const hipsPos = [hipsXOrig[i], hipsYNew[i], hipsZOrig[i] + rootSpeed * t];
    const dHips = [hipsPos[0] - hipsXOrig[i], hipsPos[1] - hipsYOrig[i], hipsPos[2] - hipsZOrig[i]];
    for (const ch of chains) {
      const st = stanceAt(ch.foot, i);
      if (!st || st.weight <= 0) continue;
      const r = reach[ch.foot];
      const plantZ = rootSpeed * st.hsTime + reach[ch.foot].jointZOffset + plantOffset;
      const T = [plantX[ch.foot], r.contactY, plantZ];
      const upperPos = w0.get(ch.upper).pos;
      const H = [upperPos[0] + dHips[0], upperPos[1] + dHips[1], upperPos[2] + dHips[2]];
      const parentName = byName.get(ch.upper).parent;
      const Rparent = parentName && w0.get(parentName) ? w0.get(parentName).R : [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      const solved = solveTwoBoneYZ(H, T, r.L1, r.L2, Rparent, r.r0Upper, r.r0Lower);
      if (solved.clamped) clampedFrames += 1;
      // Hiệu chỉnh NGANG (X): pelvis roll/yaw (±3°/±5° trong Walk) đẩy bàn
      // chân lệch X tới ±0.05 m trong stance dù Z/Y đã khóa. Xoay upper
      // quanh Z (rz) để giữ X = plantX: Y/Z gần như không đổi (bậc 2),
      // vì Rz không đổi thành phần Z của hướng chân. Lặp 2 lần (fixed-point).
      const offU = byName.get(ch.lower).pos;
      const offL = byName.get(ch.foot).pos;
      let rzU = 0;
      for (let it = 0; it < 2; it++) {
        const RU = matMul(Rparent, eulerMatXYZ([solved.rxUpperDeg, 0, rzU]));
        const RL = matMul(RU, eulerMatXYZ([solved.rxLowerDeg, 0, 0]));
        const kOff = matVec(RU, offU);
        const aOff = matVec(RL, offL);
        const ankleX = H[0] + kOff[0] + aOff[0];
        const errX = T[0] - ankleX;
        if (Math.abs(errX) < 0.0005) break;
        const sens = r.L1 * Math.cos(solved.rxUpperDeg * D2R) + r.L2 * Math.cos((solved.rxUpperDeg + solved.rxLowerDeg) * D2R);
        if (Math.abs(sens) < 0.05) break;
        rzU += clamp((errX / sens) * RAD, -15, 15);
      }
      const toeName = (profile.bones || []).find((b) => b.parent === ch.foot)?.name;
      const r0Foot = toeName ? norm3(byName.get(toeName).pos) : [0, 0, 1];
      const R2 = matMul(matMul(Rparent, eulerMatXYZ([solved.rxUpperDeg, 0, rzU])), eulerMatXYZ([solved.rxLowerDeg, 0, 0]));
      const vF = matVec(matT(R2), r0Foot);
      const rxFoot = rxForDirection(r0Foot, vF);
      // Bàn chân giữ phẳng cả roll: rz foot = −rzU (bù roll thừa hưởng).
      ikPerFoot.get(ch.foot)[i] = { rxU: solved.rxUpperDeg, rxL: solved.rxLowerDeg, rxFoot, rzU, rzFoot: -rzU, weight: st.weight };
    }
  }

  // Trọng số swing-lift: 0 trong stance, ramp lên sau toe-off, GIỮ NGUYÊN
  // tới heel-strike (KHÔNG ramp xuống trước heel-strike: hông đã hạ hết
  // vì chân kia đang stance — ramp xuống làm chân swing chìm dưới đất
  // 2 frame trước khi đáp. Xuống đất do IK blend 2 frame xử lý, mượt).
  const liftWeightAt = (foot, i) => {
    const t = times[i];
    const liftT = liftRampFrames / fps;
    const wins = windows.filter((w) => w.foot === foot);
    for (const w of wins) {
      const k0 = Math.round((t - w.startTime) / duration);
      for (const k of [k0 - 1, k0, k0 + 1]) {
        const s = w.startTime + k * duration;
        const e = w.endTime + k * duration;
        if (t >= s - 1e-9 && t <= e + 1e-9) return 0;
        if (t > e && t < e + liftT) return (t - e) / liftT;
      }
    }
    return 1;
  };

  // 3) Ghi track mới.
  for (const ch of chains) {
    const trU = out.tracks[ch.upper];
    const trL = out.tracks[ch.lower];
    const trF = out.tracks[ch.foot];
    const ik = ikPerFoot.get(ch.foot);
    const r = reach[ch.foot];
    for (let i = 0; i < n; i++) {
      const entry = ik[i];
      if (entry) {
        const w = entry.weight;
        trU.rotationsDeg[i][0] = +lerpAngleDeg(trU.rotationsDeg[i][0], entry.rxU, w).toFixed(4);
        trU.rotationsDeg[i][2] = +lerpAngleDeg(trU.rotationsDeg[i][2], entry.rzU ?? 0, w).toFixed(4);
        trL.rotationsDeg[i][0] = +lerpAngleDeg(trL.rotationsDeg[i][0], entry.rxL, w).toFixed(4);
        trF.rotationsDeg[i][0] = +lerpAngleDeg(trF.rotationsDeg[i][0], entry.rxFoot, w).toFixed(4);
        trF.rotationsDeg[i][2] = +lerpAngleDeg(trF.rotationsDeg[i][2], entry.rzFoot ?? 0, w).toFixed(4);
      } else {
        // Swing: scale góc vung upper về tầm với.
        const sw = 1; // ngoài stance => swing hoàn toàn
        void sw;
        if (swingScale < 1) {
          const orig = trU.rotationsDeg[i][0];
          trU.rotationsDeg[i][0] = +(orig * swingScale).toFixed(4);
        }
      }
      // Swing-lift: gập gối thêm để bù độ hạ hông (chân swing khỏi chìm).
      const hipDrop = hipsYOrig[i] - hipsYNew[i];
      if (hipDrop > 0.002) {
        const lw = liftWeightAt(ch.foot, i);
        if (lw > 0) {
          const kneeOrig = trL.rotationsDeg[i][0];
          const kneeRad = kneeOrig * D2R;
          const lifted = Math.acos(clamp(Math.cos(kneeRad) - hipDrop / r.L2, -1, 1)) * RAD;
          const extra = (lifted - Math.abs(kneeOrig)) * r.kneeSign;
          let nv = kneeOrig + extra * lw;
          // Kẹp theo hinge (độ lớn).
          nv = clamp(nv, -r.kneeMaxAbs, r.kneeMaxAbs);
          trL.rotationsDeg[i][0] = +nv.toFixed(4);
        }
      }
    }
  }
  if (!out.tracks.hips) {
    out.tracks.hips = { times: [...times], rotationsDeg: times.map(() => [0, 0, 0]) };
  }
  out.tracks.hips.positions = times.map((t, i) => [
    +hipsXOrig[i].toFixed(5),
    +hipsYNew[i].toFixed(5),
    +(hipsZOrig[i] + rootSpeed * t).toFixed(5),
  ]);

  // 3b) Post-pass swing clearance: lift analytic ở bước 3 thiếu ~0,03 m vì
  // swingScale làm đùi thẳng đứng hơn (chân dài theo Y hơn) + hiệu ứng
  // pelvis — đo FK thật từng frame, chân swing nào còn dưới contactY thì
  // gập gối thêm (tối đa 15 lần × 2°) tới khi đủ cao. Chỉ chạm frame có
  // trọng số IK < 1 (swing + blend); frame stance (weight 1) IK đã giữ.
  let clearanceFixedFrames = 0;
  let clearanceMaxExtraDeg = 0;
  for (const ch of chains) {
    const r = reach[ch.foot];
    const trL = out.tracks[ch.lower];
    if (!trL) continue;
    for (let i = 0; i < n; i++) {
      const entry = ikPerFoot.get(ch.foot)[i];
      if (entry && entry.weight >= 0.999) continue;
      const target = r.contactY + 0.002;
      let extra = 0;
      for (let bump = 0; bump < 15; bump++) {
        const w = fkFrame(profile, out, i);
        const e = w.get(ch.foot);
        if (!e || e.pos[1] >= target) break;
        const cur = trL.rotationsDeg[i][0];
        const next = clamp(cur + 2 * r.kneeSign, -r.kneeMaxAbs, r.kneeMaxAbs);
        if (Math.abs(next - cur) < 1e-9) break; // đã tới giới hạn hinge
        trL.rotationsDeg[i][0] = +next.toFixed(4);
        extra += 2;
      }
      if (extra > 0) {
        clearanceFixedFrames += 1;
        clearanceMaxExtraDeg = Math.max(clearanceMaxExtraDeg, extra);
      }
    }
  }

  // 4) Đo lại bằng FK trên clip đã giải — DÙNG ĐÚNG cửa sổ của clip gốc
  // (cửa sổ phát hiện lại trên clip đã giải sẽ lệch vì IK đổi track).
  const afterMeasured = measureFootSlide(out, profile, { groundY, windows });
  let loopErrorDeg = 0;
  for (const tr of Object.values(out.tracks)) {
    const a = tr.rotationsDeg[0];
    const b = tr.rotationsDeg[tr.rotationsDeg.length - 1];
    for (let k = 0; k < 3; k++) loopErrorDeg = Math.max(loopErrorDeg, Math.abs(b[k] - a[k]));
  }
  // Swing clearance: bàn chân thấp nhất ngoài stance (đo bằng cửa sổ gốc).
  const clearance = {};
  for (const ch of chains) {
    const pos = fkPositions(out, profile, ch.foot);
    const cY = reach[ch.foot].contactY;
    let minSwingY = Infinity;
    for (let i = 0; i < n; i++) {
      const st = stanceAt(ch.foot, i);
      if (st && st.weight > 0.5) continue;
      minSwingY = Math.min(minSwingY, pos[i][1]);
    }
    clearance[ch.foot] = minSwingY === Infinity ? null : +(minSwingY - cY).toFixed(4);
  }
  return {
    clip: out,
    report: {
      clipName: clip.name, mode: flight.hasFlight ? 'flight-height' : 'phase',
      flightRatio: flight.flightRatio,
      stepLengthM: +stepLengthM.toFixed(4), rootSpeedMps: +rootSpeed.toFixed(4),
      thetaMaxDeg: +thetaMaxDeg.toFixed(2), thetaOrigDeg: +thetaOrigDeg.toFixed(2),
      swingScale: +swingScale.toFixed(3), plantOffsetM: +plantOffset.toFixed(4),
      hipDropMaxM: +hipDropMaxM.toFixed(4), maxHipDropM: maxHipDrop,
      hipDropRestM: +(Math.max(...hipsYNew.map((y) => hipsRestY - y), 0)).toFixed(4),
      clampedFrames, loopErrorDeg: +loopErrorDeg.toFixed(3),
      slideBeforeM: before.maxSpanM, slideAfterM: afterMeasured.maxSpanM,
      slideBefore: before, slideAfter: afterMeasured,
      swingClearanceM: clearance,
      clearanceFixedFrames, clearanceMaxExtraDeg,
      rootTravelM: +(rootSpeed * duration).toFixed(4),
      stanceWindows: windows.length,
    },
  };
}

// Báo cáo nhanh (không giải): đo slide + pha bay + tầm với.
export function groundContactReport(clip, profile, opts = {}) {
  const slide = measureFootSlide(clip, profile, opts);
  const flight = detectFlightPhase(clip, profile, opts);
  return { clipName: clip.name, maxSpanM: slide.maxSpanM, maxPathM: slide.maxPathM, windows: slide.windows, flight, feet: slide.feet };
}
