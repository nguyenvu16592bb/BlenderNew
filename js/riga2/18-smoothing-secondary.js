// 18-smoothing-secondary.js
// RIGA 2.0 — Làm mượt clip + chuyển động phụ (secondary motion) cho clip thuần.
// ES module thuần: không DOM, không import three, không mutate input.
// Export: catmullRomSmooth, bakeClip, addSecondaryMotion, smoothClip
// (+ catmullRomPoint phụ trợ), theo đúng schema trong CONTRACT.md.
//
//   catmullRomSmooth(values, times, opts)
//     values: mảng số [v0, v1, ...] hoặc mảng vec [ [x,y,z], ... ].
//     times: mảng thời gian tương ứng (chỉ dùng để kiểm độ dài; kernel làm
//       mượt theo chỉ số mẫu — xem giới hạn dưới).
//     opts: {strength: 0..1 (mặc định 1), passes: số lượt (mặc định 1)}.
//     Trả mảng cùng dạng, GIỮ NGUYÊN điểm đầu/cuối.
//   bakeClip(clip, fps): lấy mẫu lại đều theo fps (nội suy tuyến tính),
//     trả clip mới, không đổi tên/duration/procedural.
//   addSecondaryMotion(clip, profile, {tailLag, earLag, hornLag}):
//     đuôi/tai/sừng dao động trễ pha theo chuyển động hông/đầu — lấy tín hiệu
//     từ track hips (cho đuôi) và track head (cho tai/sừng), trễ lag*(i+1)
//     dọc chuỗi đuôi, biên độ tăng dần ra ngọn (gain 1+0.15*i, hiệu ứng roi).
//     Trả clip mới, không mutate clip gốc.
//   smoothClip(clip): catmullRomSmooth từng track + bake lại theo fps gốc,
//     GIỮ peak >= 90% biên độ gốc (thử strength 1 → 0.5 → 0.25, track nào
//     cũng không đạt thì giữ strength nhỏ nhất — xem giới hạn).
//
// GIỚI HẠN (thật):
// - catmullRomSmooth dùng kernel Catmull-Rom theo CHỈ SỐ mẫu (giả định mẫu
//   gần đều nhau); clip có times không đều nên bakeClip trước rồi mới smooth.
//   Kernel 5 điểm [-0.03125, 0.25, 0.5625, 0.25, -0.03125] là trung bình 2
//   midpoint Catmull-Rom kề nhau; đầu/cuối đoạn dùng kernel 3 điểm.
//   Đây là làm mượt, KHÔNG phải nội suy spline qua điểm mới.
// - addSecondaryMotion chỉ CỘNG dao động nhỏ vào tail/ear/horn; nó không
//   mô phỏng lò xo/vật lý thật (không có khối lượng, giảm chấn) và không
//   chạm vào xương chính nên không làm mất peak của đòn đánh.
// - smoothClip giữ peak theo từng track (max |giá trị| toàn track); peak
//   của 1 thành phần riêng lẻ có thể lệch nhẹ hơn 10% nếu track đó có
//   nhiều thành phần — kiểm trong test chỉ đo peak toàn track.

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

// Điểm trên đoạn Catmull-Rom qua p0..p3 tại t (0..1). Dạng chuẩn CR:
// P(t) = 0.5 * [(2*P1) + (-P0+P2)*t + (2*P0-5*P1+4*P2-P3)*t^2
//               + (-P0+3*P1-3*P2+P3)*t^3]
export function catmullRomPoint(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

export function catmullRomSmooth(values, times, opts = {}) {
  const { strength = 1, passes = 1 } = opts;
  const n = values.length;
  const copy = (v) => (Array.isArray(v) ? [...v] : v);
  if (times && times.length !== n) {
    throw new Error(`catmullRomSmooth: values (${n}) và times (${times.length}) lệch độ dài`);
  }
  if (n < 3 || !(strength > 0)) return values.map(copy);
  const isVec = Array.isArray(values[0]);
  const dim = isVec ? values[0].length : 1;
  const at = (arr, i, k) => (isVec ? arr[i][k] : arr[i]);
  let cur = values.map(copy);
  for (let pass = 0; pass < passes; pass++) {
    const sm = cur.map(copy);
    for (let i = 1; i < n - 1; i++) {
      for (let k = 0; k < dim; k++) {
        let v;
        if (i >= 2 && i <= n - 3) {
          // Trung bình 2 midpoint Catmull-Rom kề nhau (xem header).
          v =
            -0.03125 * at(cur, i - 2, k) +
            0.25 * at(cur, i - 1, k) +
            0.5625 * at(cur, i, k) +
            0.25 * at(cur, i + 1, k) -
            0.03125 * at(cur, i + 2, k);
        } else {
          v = 0.25 * at(cur, i - 1, k) + 0.5 * at(cur, i, k) + 0.25 * at(cur, i + 1, k);
        }
        if (isVec) sm[i][k] = v;
        else sm[i] = v;
      }
    }
    if (strength >= 1) {
      cur = sm; // điểm đầu/cuối đã giữ nguyên trong vòng lặp trên
    } else {
      cur = cur.map((v, i) => {
        if (i === 0 || i === n - 1) return copy(v);
        if (isVec) return v.map((c, k) => c + (sm[i][k] - c) * strength);
        return v + (sm[i] - v) * strength;
      });
    }
  }
  return cur;
}

// Nội suy tuyến tính 1 vec tại thời điểm t (kẹp 2 đầu).
function sampleVecAt(times, values, t) {
  if (t <= times[0]) return [...values[0]];
  if (t >= times[times.length - 1]) return [...values[values.length - 1]];
  let i = 0;
  while (i < times.length - 2 && times[i + 1] < t) i++;
  const u = (t - times[i]) / (times[i + 1] - times[i]);
  return values[i].map((v, k) => v + (values[i + 1][k] - v) * u);
}

function timesFor(duration, fps) {
  const n = Math.round(duration * fps) + 1;
  const times = new Array(n);
  for (let i = 0; i < n; i++) times[i] = i / fps;
  times[n - 1] = duration;
  return times;
}

export function bakeClip(clip, fps = 30) {
  const times = timesFor(clip.duration, fps);
  const tracks = {};
  for (const [name, tr] of Object.entries(clip.tracks)) {
    const nt = {
      times: [...times],
      rotationsDeg: times.map((t) => sampleVecAt(tr.times, tr.rotationsDeg, t).map((v) => +v.toFixed(4))),
    };
    if (tr.positions) {
      nt.positions = times.map((t) => sampleVecAt(tr.times, tr.positions, t).map((v) => +v.toFixed(5)));
    }
    tracks[name] = nt;
  }
  return { name: clip.name, duration: clip.duration, fps, procedural: true, tracks };
}

function tailBones(profile) {
  return (profile.bones || [])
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

export function addSecondaryMotion(clip, profile, { tailLag = 0.12, earLag = 0.08, hornLag = 0.05 } = {}) {
  const out = cloneClip(clip);
  const firstKey = Object.keys(out.tracks)[0];
  if (!firstKey) return out;
  const times = out.tracks[firstKey].times;
  const boneSet = new Set((profile.bones || []).map((b) => b.name));
  const hips = clip.tracks.hips || null;
  const head = clip.tracks.head || null;

  const ensureTrack = (name) => {
    if (!out.tracks[name]) {
      out.tracks[name] = { times: [...times], rotationsDeg: times.map(() => [0, 0, 0]) };
    }
    return out.tracks[name];
  };

  // Đuôi: dao động theo xoay hông, trễ dần từ gốc ra ngọn (lag * (i+1)),
  // biên độ tăng dần ra ngọn (hiệu ứng roi: gain = 1 + 0.15*i).
  const tails = tailBones(profile);
  tails.forEach((name, i) => {
    if (!boneSet.has(name) || !hips) return;
    const tr = ensureTrack(name);
    const lag = tailLag * (i + 1);
    const gain = 1 + 0.15 * i;
    for (let k = 0; k < times.length; k++) {
      const drv = sampleVecAt(hips.times, hips.rotationsDeg, Math.max(0, times[k] - lag));
      tr.rotationsDeg[k][1] += 0.7 * gain * drv[1]; // ry theo xoay hông
      tr.rotationsDeg[k][2] += 0.5 * gain * drv[2]; // rz theo lắc hông
    }
  });

  // Tai / sừng: dao động theo xoay đầu, trễ earLag / hornLag.
  for (const side of ['L', 'R']) {
    const ear = `ear_${side}`;
    if (boneSet.has(ear) && head) {
      const tr = ensureTrack(ear);
      for (let k = 0; k < times.length; k++) {
        const drv = sampleVecAt(head.times, head.rotationsDeg, Math.max(0, times[k] - earLag));
        tr.rotationsDeg[k][1] += 0.5 * drv[1];
        tr.rotationsDeg[k][2] += 0.4 * drv[2];
      }
    }
    const horn = `horn_${side}`;
    if (boneSet.has(horn) && head) {
      const tr = ensureTrack(horn);
      for (let k = 0; k < times.length; k++) {
        const drv = sampleVecAt(head.times, head.rotationsDeg, Math.max(0, times[k] - hornLag));
        tr.rotationsDeg[k][2] += 0.35 * drv[2];
      }
    }
  }
  return out;
}

function trackPeak(values) {
  let m = 0;
  for (const v of values) {
    if (Array.isArray(v)) {
      for (const c of v) m = Math.max(m, Math.abs(c));
    } else {
      m = Math.max(m, Math.abs(v));
    }
  }
  return m;
}

// Làm mượt 1 mảng vec, giữ peak >= 90% gốc (thử strength giảm dần).
function smoothValuesKeepPeak(values, times) {
  const origPeak = trackPeak(values);
  if (origPeak === 0) return values.map((v) => (Array.isArray(v) ? [...v] : v));
  let best = null;
  for (const s of [1, 0.5, 0.25]) {
    const sm = catmullRomSmooth(values, times, { strength: s, passes: 1 });
    best = sm;
    if (trackPeak(sm) >= 0.9 * origPeak) break;
  }
  return best;
}

export function smoothClip(clip) {
  const tracks = {};
  for (const [name, tr] of Object.entries(clip.tracks)) {
    const nt = {
      times: [...tr.times],
      rotationsDeg: smoothValuesKeepPeak(tr.rotationsDeg, tr.times),
    };
    if (tr.positions) {
      nt.positions = smoothValuesKeepPeak(tr.positions, tr.times);
    }
    tracks[name] = nt;
  }
  const smoothed = { name: clip.name, duration: clip.duration, fps: clip.fps, procedural: true, tracks };
  return bakeClip(smoothed, clip.fps);
}
