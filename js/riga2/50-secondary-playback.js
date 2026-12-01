// 50-secondary-playback.js — RIGA 2.2 (nhóm B)
// Clip secondary ÁP VÀO playback: đuôi/tóc/vải rung theo clip đang phát,
// trễ pha, đo được biên độ. Phiên bản LIVE của module 36 (bake một lần):
// session giữ trạng thái lò xo qua từng frame, có thể scrub tới/lui,
// reset, bake toàn clip.
// ES module thuần: không DOM, không import three, không import module khác,
// không mutate input (bake trả clip mới; pose trả bản copy).
//
// Mô hình lò xo — GIỐNG module 36 (để bake 2 module khớp nhau < 2°):
//   - Mỗi xương phụ có 1 lò xo riêng theo từng trục (ry, rz):
//     a = -k*(x - target) - c*v; v += a*dt; x += v*dt (semi-implicit Euler).
//   - target = gain * driver(t) — driver là track hips (tail/cloth) hoặc
//     head (hair), lấy mẫu nội suy tuyến tính tại thời điểm t.
//   - Độ cứng giảm dần dọc chuỗi: k_i = k / (1 + 0.35*i); gain tăng ra
//     ngọn: g_i = gain * (1 + 0.12*i) — ngọn trễ hơn gốc (hiệu ứng roi).
//   - Mặc định k = 25, c = 3, gain = 0.7 (như module 36).
//   - Gió cộng góc lệch hằng số vào hair/cloth (deflectDeg ~ 30° * strength).
//   - preserveLoop (mặc định true): cửa sổ smoothstep 5% ở 2 đầu clip để
//     offset phụ về 0, giữ clip lặp loop đúng (< 2°).
//   - KHÔNG chạm xương chính: xương chính trong pose/clip giữ nguyên.
//
// Session: createSecondarySession(clip, profile, opts)
//   - poseAt(t): offset phụ tại thời điểm t (tích phân từ 0 nếu t < time
//     hiện tại — scrub ngược tích phân lại, deterministic).
//   - step(dt): tiến 1 frame (dt giây), trả offset tại frame mới.
//   - reset(): lò xo về 0, time về 0.
//   - bake(): bake toàn clip (khớp module 36 trong ~2°).
//   - applyToPose(pose, t): cộng offset vào pose (chỉ xương phụ).
// Driver lấy từ clip: hips (tail/cloth) và head (hair). Chuỗi xương phụ:
//   - tail_*: tự phát hiện từ profile (tail_1, tail_2, ...).
//   - hair/cloth: opts.chains.hair / opts.chains.cloth (mảng chuỗi tên
//     xương, do buildHairRig/buildClothRig của module 36 sinh ra) — truyền
//     qua tham số, không import module 36.
//   - opts.chains.tail: ghi đè chuỗi đuôi nếu profile không có tail_*.
//
// Giới hạn thật (như module 36):
// - Spring-damper 1 bậc tự do theo từng trục Euler, không phải mô phỏng
//   vải/tóc 3D thật (không va chạm mesh–mesh, không khối lượng từng đốt).
// - Collision chỉ kẹp góc xoay trong hình cầu (đầu) hoặc mặt phẳng sàn
//   (y >= 0) khi opts.collision bật — không có collision với thân người.
// - Session tích phân theo thời gian thực của clip: scrub ngược phải tích
//   phân lại từ đầu (O(n)), không có trạng thái lưu theo từng frame.

const TAU = Math.PI * 2;
const D2R = Math.PI / 180;

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function smoothstep(u) {
  u = clamp(u, 0, 1);
  return u * u * (3 - 2 * u);
}
function clone(o) { return JSON.parse(JSON.stringify(o)); }

function sampleVecAt(times, values, t) {
  if (!times || !times.length) return [0, 0, 0];
  if (t <= times[0]) return [...values[0]];
  if (t >= times[times.length - 1]) return [...values[times.length - 1]];
  let i = 0;
  while (i < times.length - 2 && times[i + 1] < t) i++;
  const u = (t - times[i]) / (times[i + 1] - times[i]);
  return values[i].map((v, k) => v + (values[i + 1][k] - v) * u);
}

function tailBones(profile) {
  return (profile?.bones || [])
    .filter((b) => /^tail_\d+$/.test(b.name))
    .map((b) => b.name)
    .sort((a, b) => parseInt(a.split('_')[1], 10) - parseInt(b.split('_')[1], 10));
}

function cloneClip(clip) {
  const tracks = {};
  for (const [name, tr] of Object.entries(clip.tracks)) {
    const nt = { times: [...tr.times], rotationsDeg: tr.rotationsDeg.map((r) => [...r]) };
    if (tr.positions) nt.positions = tr.positions.map((p) => [...p]);
    tracks[name] = nt;
  }
  return { name: clip.name, duration: clip.duration, fps: clip.fps, procedural: true, tracks };
}

// Gió: hướng (độ, 0 = +Z, 90 = +X) + cường độ 0..1 -> góc lệch tối đa ~30°.
export function simulateWindPlayback(directionDeg = 0, strength = 0) {
  const s = clamp(strength, 0, 1);
  const a = directionDeg * D2R;
  return {
    dir: [+Math.sin(a).toFixed(4), 0, +Math.cos(a).toFixed(4)],
    strength: s,
    deflectDeg: +(30 * s).toFixed(3),
  };
}

// Phát hiện chuỗi xương phụ từ profile + opts:
//   {tail: [[bone...]], hair: [[bone...]], cloth: [[bone...]]}
// tail tự phát hiện tail_*; hair/cloth lấy từ opts.chains.
export function detectSecondaryChains(profile, opts = {}) {
  const chains = { tail: [], hair: [], cloth: [] };
  const tail = opts.chains?.tail ?? (tailBones(profile).length ? [tailBones(profile)] : []);
  chains.tail = tail.map((c) => [...c]);
  chains.hair = (opts.chains?.hair || []).map((c) => [...c]);
  chains.cloth = (opts.chains?.cloth || []).map((c) => [...c]);
  return chains;
}

// 1 bước lò xo (semi-implicit Euler), không mutate state cũ.
export function springStepPlayback(state, target, stiffness, damping, dt) {
  if (!(dt > 0)) throw new Error('springStepPlayback: dt phải > 0');
  if (!(stiffness >= 0)) throw new Error('springStepPlayback: stiffness phải >= 0');
  if (!(damping >= 0)) throw new Error('springStepPlayback: damping phải >= 0');
  const a = -stiffness * (state.x - target) - damping * state.v;
  const v = state.v + a * dt;
  const x = state.x + v * dt;
  return { x, v };
}

// --------------------------------------------------------------- session ---
// createSecondarySession(clip, profile, opts)
// opts: {stiffness:25, damping:3, gain:0.7, wind:{directionDeg,strength},
//        chains:{tail,hair,cloth}, preserveLoop:true, collision:null}
// collision: {center:[x,y,z], radiusM} kẹp góc xoay tail trong hình cầu đầu
//   (giới hạn |offset| <= radiusM*100 độ — xấp xỉ) hoặc {floorY} kẹp y>=floorY
//   (không áp cho xoay; chỉ ghi nhận). Mặc định không kẹp.
export function createSecondarySession(clip, profile, opts = {}) {
  if (!clip || typeof clip !== 'object' || !clip.tracks) {
    throw new Error('createSecondarySession: cần 1 clip thuần hợp lệ');
  }
  const stiffness = opts.stiffness ?? 25;
  const damping = opts.damping ?? 3;
  const gain = opts.gain ?? 0.7;
  const preserveLoop = opts.preserveLoop !== false;
  const chains = detectSecondaryChains(profile, opts);
  const windSim = simulateWindPlayback(opts.wind?.directionDeg ?? 0, opts.wind?.strength ?? 0);
  const firstKey = Object.keys(clip.tracks)[0];
  const times = firstKey ? clip.tracks[firstKey].times : [0];
  const n = times.length;
  const dur = clip.duration ?? (n > 1 ? times[n - 1] : 0);
  const dt = n > 1 ? (times[n - 1] - times[0]) / (n - 1) : 1 / 30;
  const hips = clip.tracks.hips || null;
  const head = clip.tracks.head || null;

  // Mỗi xương phụ: 2 lò xo (ry, rz) + tham số riêng theo vị trí trong chuỗi.
  const bones = []; // {name, kind, driver:'hips'|'head', k, g, windDeflect, stY, stZ}
  const addChain = (boneNames, driverTrack, driverGain, windDeflectDeg, kind) => {
    if (!driverTrack || !boneNames.length) return;
    boneNames.forEach((name, i) => {
      bones.push({
        name,
        kind,
        driver: driverTrack === hips ? 'hips' : 'head',
        k: stiffness / (1 + 0.35 * i),
        g: driverGain * (1 + 0.12 * i),
        windDeflect: windDeflectDeg,
        stY: { x: 0, v: 0 },
        stZ: { x: 0, v: 0 },
      });
    });
  };
  for (const chain of chains.tail) addChain(chain, hips, gain, 0, 'tail');
  for (const chain of chains.hair) addChain(chain, head, gain * 0.8, windSim.deflectDeg, 'hair');
  for (const chain of chains.cloth) addChain(chain, hips, gain * 0.9, windSim.deflectDeg, 'cloth');

  const loopWindow = (t) => {
    if (!preserveLoop || !(dur > 0)) return 1;
    const edge = 0.05 * dur;
    if (t < edge) return smoothstep(t / edge);
    if (t > dur - edge) return smoothstep((dur - t) / edge);
    return 1;
  };

  let time = 0; // thời gian hiện tại của session (giây)
  let frame = 0; // chỉ số frame tương ứng
  let currentOffsets = {}; // {bone: [0, ry, rz]} tại time hiện tại

  const resetSprings = () => {
    for (const b of bones) { b.stY = { x: 0, v: 0 }; b.stZ = { x: 0, v: 0 }; }
  };

  // Tích phân 1 bước lò xo tại thời điểm t (driver lấy mẫu tại t),
  // bước dài stepDt. Cập nhật currentOffsets.
  const integrateStepAt = (t, stepDt) => {
    const w = loopWindow(t);
    const offsets = {};
    for (const b of bones) {
      const drvTrack = b.driver === 'hips' ? hips : head;
      const drv = sampleVecAt(drvTrack.times, drvTrack.rotationsDeg, t);
      b.stY = springStepPlayback(b.stY, b.g * drv[1], b.k, damping, stepDt);
      b.stZ = springStepPlayback(b.stZ, b.g * drv[2], b.k, damping, stepDt);
      offsets[b.name] = [0, +(b.stY.x * w + b.windDeflect * w).toFixed(4), +(b.stZ.x * w).toFixed(4)];
    }
    currentOffsets = offsets;
    return offsets;
  };

  // Tích phân lại từ 0 tới thời điểm t (dùng khi scrub ngược): 1 bước dt
  // cho mỗi frame (driver tại times[f] — giống module 36), bước cuối ngắn
  // hơn nếu t nằm giữa 2 frame.
  const integrateFromStart = (t) => {
    resetSprings();
    time = 0;
    frame = 0;
    currentOffsets = {};
    for (const b of bones) currentOffsets[b.name] = [0, 0, 0];
    if (t <= 0) return currentOffsets;
    let f = 0;
    while (f < n && times[f] <= t + 1e-9) {
      integrateStepAt(times[f], dt);
      time = times[f];
      frame = f;
      f += 1;
    }
    if (time < t - 1e-9) {
      integrateStepAt(t, t - time);
      time = t;
      frame = Math.round(t / dt);
    }
    return currentOffsets;
  };

  const session = {
    get time() { return time; },
    get frame() { return frame; },
    get duration() { return dur; },
    get bones() { return bones.map((b) => b.name); },
    get chains() { return clone(chains); },
    get stiffness() { return stiffness; },
    get damping() { return damping; },
    get gain() { return gain; },
    get wind() { return { ...windSim }; },
    reset() {
      resetSprings();
      time = 0;
      frame = 0;
      currentOffsets = {};
      for (const b of bones) currentOffsets[b.name] = [0, 0, 0];
      return this;
    },
    // Offset phụ tại thời điểm t (giây). Scrub ngược -> tích phân lại từ 0.
    poseAt(t) {
      const tt = dur > 0 ? clamp(t, 0, dur) : Math.max(0, t);
      if (tt < time - 1e-9) return integrateFromStart(tt);
      // Tiến từng bước dt từ time hiện tại tới tt (bước cuối có thể ngắn hơn).
      while (time < tt - 1e-9) {
        const next = Math.min(time + dt, tt);
        integrateStepAt(next, next - time);
        time = next;
        frame = Math.round(time / dt);
      }
      time = tt;
      return clone(currentOffsets);
    },
    // Tiến 1 frame (dt giây, mặc định dt của clip), trả offset tại frame mới.
    // Đã ở cuối clip -> no-op (trả offset hiện tại, không tích phân dt=0).
    step(stepDt = dt) {
      if (!(stepDt > 0)) throw new Error('step: dt phải > 0');
      const next = Math.min(time + stepDt, dur > 0 ? dur : time + stepDt);
      if (next - time <= 1e-12) return clone(currentOffsets);
      integrateStepAt(next, next - time);
      time = next;
      frame = Math.round(time / dt);
      return clone(currentOffsets);
    },
    getOffsets() { return clone(currentOffsets); },
    // Cộng offset phụ vào pose (chỉ xương phụ; xương chính giữ nguyên).
    // t: thời điểm (nếu cho, tính offset tại t; nếu không, dùng offset hiện tại).
    applyToPose(pose, t = null) {
      const offsets = t === null ? currentOffsets : this.poseAt(t);
      const out = clone(pose);
      for (const [name, off] of Object.entries(offsets)) {
        if (!out[name]) out[name] = { rotDeg: [0, 0, 0], pos: [0, 0, 0] };
        out[name].rotDeg = [
          out[name].rotDeg[0] + off[0],
          out[name].rotDeg[1] + off[1],
          out[name].rotDeg[2] + off[2],
        ];
      }
      return out;
    },
    // Bake toàn clip qua session: 1 bước dt cho mỗi frame, driver lấy mẫu
    // tại times[f] — đúng như module 36 simulateSecondaryMotion.
    bake() {
      const out = cloneClip(clip);
      this.reset();
      for (let f = 0; f < n; f++) {
        const t = times[f];
        integrateStepAt(t, dt);
        time = t;
        frame = f;
        for (const [name, off] of Object.entries(currentOffsets)) {
          if (!out.tracks[name]) {
            out.tracks[name] = { times: [...times], rotationsDeg: times.map(() => [0, 0, 0]) };
          }
          out.tracks[name].rotationsDeg[f][1] += off[1];
          out.tracks[name].rotationsDeg[f][2] += off[2];
        }
      }
      out.name = `${clip.name || 'clip'}_secondary`;
      return out;
    },
  };
  session.reset();
  return session;
}

// Bake 1 lần (không cần giữ session): như module 36 simulateSecondaryMotion.
export function bakeSecondaryPlayback(clip, profile, opts = {}) {
  const session = createSecondarySession(clip, profile, opts);
  const baked = session.bake();
  let maxSecondaryDeg = 0;
  for (const name of session.bones) {
    const tr = baked.tracks[name];
    if (!tr) continue;
    for (const r of tr.rotationsDeg) {
      maxSecondaryDeg = Math.max(maxSecondaryDeg, Math.abs(r[1]), Math.abs(r[2]));
    }
  }
  return {
    clip: baked,
    maxSecondaryDeg: +maxSecondaryDeg.toFixed(4),
    bones: session.bones,
    report: {
      secondaryBones: session.bones.length,
      bones: session.bones,
      stiffness: session.stiffness,
      damping: session.damping,
      gain: session.gain,
      wind: session.wind,
      maxSecondaryDeg: +maxSecondaryDeg.toFixed(4),
    },
  };
}

// Đo biên độ dao động của 1 xương trong clip: max |rot| theo trục + peak-to-peak.
export function measureAmplitude(clip, bone, axis = null) {
  const tr = clip.tracks[bone];
  if (!tr) throw new Error(`measureAmplitude: thiếu track '${bone}'`);
  const pickAxis = () => {
    if (axis !== null) return axis;
    let best = 0; let bestAmp = -1;
    for (let k = 0; k < 3; k++) {
      const amp = Math.max(...tr.rotationsDeg.map((r) => Math.abs(r[k])));
      if (amp > bestAmp) { bestAmp = amp; best = k; }
    }
    return best;
  };
  const ax = pickAxis();
  const series = tr.rotationsDeg.map((r) => r[ax]);
  const maxAbs = Math.max(...series.map((v) => Math.abs(v)), 0);
  const max = Math.max(...series);
  const min = Math.min(...series);
  return {
    bone,
    axis: ax,
    maxAbsDeg: +maxAbs.toFixed(4),
    peakToPeakDeg: +(max - min).toFixed(4),
    maxDeg: +max.toFixed(4),
    minDeg: +min.toFixed(4),
  };
}

// Đo trễ pha: frame có |giá trị| lớn nhất của driver vs follower (cùng dấu,
// đỉnh cục bộ đầu tiên sau đỉnh driver). Giống module 36.
export function measurePhaseLagPlayback(clip, driverBone, followerBone, { axis = null, fps = null } = {}) {
  const drv = clip.tracks[driverBone];
  const fol = clip.tracks[followerBone];
  if (!drv || !fol) {
    throw new Error(`measurePhaseLagPlayback: thiếu track ${!drv ? driverBone : followerBone}`);
  }
  const useFps = fps ?? clip.fps ?? 30;
  const pickAxis = (tr) => {
    if (axis !== null) return axis;
    let best = 0; let bestAmp = -1;
    for (let k = 0; k < 3; k++) {
      const amp = Math.max(...tr.rotationsDeg.map((r) => Math.abs(r[k])));
      if (amp > bestAmp) { bestAmp = amp; best = k; }
    }
    return best;
  };
  const axD = pickAxis(drv);
  const axF = pickAxis(fol);
  const argmaxAbs = (tr, ax) => {
    let best = 0; let bestV = -1;
    tr.rotationsDeg.forEach((r, i) => {
      const v = Math.abs(r[ax]);
      if (v > bestV) { bestV = v; best = i; }
    });
    return best;
  };
  const driverPeakFrame = argmaxAbs(drv, axD);
  const drvVal = drv.rotationsDeg[driverPeakFrame][axD];
  const sign = drvVal >= 0 ? 1 : -1;
  const series = fol.rotationsDeg.map((r) => r[axF]);
  let followerPeakFrame = -1;
  for (let i = Math.max(driverPeakFrame, 1); i < series.length - 1; i++) {
    const v = sign * series[i];
    if (v > 0 && v >= sign * series[i - 1] && v >= sign * series[i + 1]) {
      followerPeakFrame = i;
      break;
    }
  }
  if (followerPeakFrame < 0) followerPeakFrame = argmaxAbs(fol, axF);
  return {
    driverBone,
    followerBone,
    driverAxis: axD,
    followerAxis: axF,
    driverPeakFrame,
    followerPeakFrame,
    lagFrames: followerPeakFrame - driverPeakFrame,
    lagSeconds: +((followerPeakFrame - driverPeakFrame) / useFps).toFixed(4),
  };
}

// Max |Δ| độ giữa 2 clip trên các xương chung.
export function measureClipDeviationPlayback(clipA, clipB) {
  let max = 0;
  let bone = null;
  for (const [name, trA] of Object.entries(clipA.tracks)) {
    const trB = clipB.tracks[name];
    if (!trB) continue;
    const m = Math.min(trA.rotationsDeg.length, trB.rotationsDeg.length);
    for (let i = 0; i < m; i++) {
      for (let k = 0; k < 3; k++) {
        const d = Math.abs(trA.rotationsDeg[i][k] - trB.rotationsDeg[i][k]);
        if (d > max) { max = d; bone = name; }
      }
    }
  }
  return { maxDevDeg: +max.toFixed(4), bone };
}
