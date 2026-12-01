// 20-validate-deform.js — RIGA 2.0 (nhóm D)
// Kiểm biến dạng / khớp cho clip và profile, thuần toán. KHÔNG import three,
// KHÔNG dùng DOM, KHÔNG side-effect. Mọi kết quả trả số đo thật (góc, mét,
// frame), không boolean suông.
// Làm gì: jointAngleDeg, hingeTwistDeg, travelDistance, footSlideEstimate,
// validateClip (theo CONTRACT: hinge limit, twist > 15°, limb-dead),
// validateProfileRig, validatePose.
// Giới hạn thật:
// - travel tay/chân được ước lượng bằng biên độ góc * chiều dài xương;
//   chuỗi chi lấy từ profile.ikChains (arm*/leg*/tail) gộp với danh sách
//   tên human cũ — profile quadruped/bò sát/nhện không có tên upperArm_L
//   nên chỉ dùng tên cũ sẽ đo travel = 0 sai. Chỉ khi track có positions
//   thật thì mới đo travel bằng travelDistance. Đây là ước lượng, không
//   phải đo mocap.
// - limb-dead: MỘT chi có track nhưng đứng yên (vd tay trái giữ thế thủ
//   trong Attack) chỉ là cảnh báo — FAIL chỉ khi KHÔNG chi nào cử động
//   trên clip phải cử động (toàn bộ tay/chân chết).
// - hinge-limit: kiểm FAIL theo tên human (elbow/knee/wrist/ankle) như cũ;
//   với chain non-human, góc khớp cuối chuỗi được báo trong jointRanges
//   (đo thật, không gate) vì profile và clip đang dùng dấu gập ngược nhau
//   ở chân trước (elbowFront min -130..0) — cần quyết dấu trước khi gate.
// - footSlideEstimate chỉ có ý nghĩa khi positions là vị trí bàn chân theo
//   thời gian; với clip thuần thường trả slideM = 0 và groundFrames = 0.

const DEG = 180 / Math.PI;
const RAD = Math.PI / 180;

// Các khớp bản lề: xương con cần kiểm + hinge tương ứng trong profile.hinge.
const HINGE_JOINTS = [
  { bones: ['lowerArm_L', 'lowerArm_R'], hinge: 'elbow', label: 'elbow' },
  { bones: ['lowerLeg_L', 'lowerLeg_R'], hinge: 'knee', label: 'knee' },
  { bones: ['hand_L', 'hand_R'], hinge: 'wrist', label: 'wrist' },
  { bones: ['foot_L', 'foot_R'], hinge: 'ankle', label: 'ankle' },
];

// Clip có tên thuộc nhóm này được coi là "phải cử động tay/chân".
const MOTION_CLIPS = new Set([
  'walk', 'run', 'attack', 'jump', 'hurt', 'death', 'wave',
  'thrust', 'slash', 'kick', 'punch', 'dance', 'cast',
]);

function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function len(a) { return Math.hypot(a[0], a[1], a[2]); }
function norm(a) { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function isVec(v) {
  return Array.isArray(v) && v.length >= 3 && v.every((x) => Number.isFinite(x));
}

// Góc tại p1 giữa hai đoạn p1->p0 và p1->p2, tính bằng độ, 0..180.
// 3 điểm vuông góc => 90°.
export function jointAngleDeg(p0, p1, p2) {
  if (!isVec(p0) || !isVec(p1) || !isVec(p2)) return NaN;
  const a = norm(sub(p0, p1));
  const b = norm(sub(p2, p1));
  return Math.acos(clamp(dot(a, b), -1, 1)) * DEG;
}

// Độ xoắn (twist) quanh trục khớp p1->p2, tính bằng độ, 0..180.
// p0->p1 là đoạn gần (proximal), p2->p3 là đoạn xa (distal); twist là góc
// giữa hình chiếu của hai đoạn lên mặt phẳng vuông góc với trục p1->p2.
export function hingeTwistDeg(p0, p1, p2, p3) {
  if (!isVec(p0) || !isVec(p1) || !isVec(p2) || !isVec(p3)) return NaN;
  const axis = norm(sub(p2, p1));
  const proj = (v) => {
    const d = dot(v, axis);
    return norm([v[0] - axis[0] * d, v[1] - axis[1] * d, v[2] - axis[2] * d]);
  };
  const a = proj(sub(p1, p0));
  const b = proj(sub(p3, p2));
  if (len(a) < 1e-9 || len(b) < 1e-9) return 0;
  return Math.acos(clamp(dot(a, b), -1, 1)) * DEG;
}

// Tổng quãng đường đi qua của một chuỗi vị trí [x,y,z], tính bằng mét.
export function travelDistance(positions) {
  if (!Array.isArray(positions) || positions.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < positions.length; i++) {
    if (isVec(positions[i - 1]) && isVec(positions[i])) total += len(sub(positions[i], positions[i - 1]));
  }
  return total;
}

// Ước lượng trượt chân: quãng đường ngang (XZ) đi được trong khi bàn chân
// ở sát đất (y <= groundY + 0.05). positions: vị trí bàn chân theo thời gian.
// Trả {slideM, groundFrames, totalFrames, maxGroundStepM}.
export function footSlideEstimate(positions, opts = {}) {
  const groundY = opts.groundY ?? 0.02;
  const eps = 0.05;
  const out = { slideM: 0, groundFrames: 0, totalFrames: 0, maxGroundStepM: 0 };
  if (!Array.isArray(positions)) return out;
  out.totalFrames = positions.length;
  let prev = null;
  for (const p of positions) {
    if (!isVec(p)) { prev = null; continue; }
    if (p[1] <= groundY + eps) {
      out.groundFrames += 1;
      if (prev) {
        const step = Math.hypot(p[0] - prev[0], p[2] - prev[2]);
        out.slideM += step;
        out.maxGroundStepM = Math.max(out.maxGroundStepM, step);
      }
    }
    prev = p;
  }
  return out;
}

// Biên độ góc (độ) lớn nhất của một track rotationsDeg, theo từng trục và
// theo độ lớn vector (max-min từng trục rồi lấy norm).
function rotationRangeDeg(track) {
  if (!track || !Array.isArray(track.rotationsDeg) || track.rotationsDeg.length === 0) {
    return { perAxis: [0, 0, 0], magnitudeDeg: 0, frames: 0 };
  }
  const mins = [Infinity, Infinity, Infinity];
  const maxs = [-Infinity, -Infinity, -Infinity];
  let frames = 0;
  for (const e of track.rotationsDeg) {
    if (!Array.isArray(e)) continue;
    frames += 1;
    for (let i = 0; i < 3; i++) {
      if (Number.isFinite(e[i])) { mins[i] = Math.min(mins[i], e[i]); maxs[i] = Math.max(maxs[i], e[i]); }
    }
  }
  if (!frames) return { perAxis: [0, 0, 0], magnitudeDeg: 0, frames: 0 };
  const perAxis = maxs.map((m, i) => (Number.isFinite(m) ? m - mins[i] : 0));
  return { perAxis, magnitudeDeg: Math.hypot(...perAxis), frames };
}

// Ước lượng quãng đường đầu chi (m): nếu track có positions thật thì đo trực
// tiếp; nếu không thì cộng dồn biên độ góc (rad) * chiều dài xương từng đốt.
function estimateLimbTravel(clip, profile, boneNames) {
  const boneLen = new Map(
    (profile?.bones ?? []).map((b) => [b.name, (typeof b.lengthM === 'number' ? b.lengthM : 0.3)]));
  let travel = 0;
  let measured = false;
  for (const name of boneNames) {
    const track = clip?.tracks?.[name];
    if (!track) continue;
    if (Array.isArray(track.positions) && track.positions.length >= 2) {
      travel = Math.max(travel, travelDistance(track.positions));
      measured = true;
    } else {
      const range = rotationRangeDeg(track);
      travel += (boneLen.get(name) ?? 0.3) * range.magnitudeDeg * RAD;
    }
  }
  return { travelM: travel, measured };
}

function hingeOf(profile, key) {
  return profile?.hinge?.[key] ?? null;
}

// Chuỗi chi từ profile.ikChains: [{id, kind: 'wrist'|'foot'|'tail'|'other',
// bones: [mid, end, effector], effector}]. Nguồn chuẩn theo CONTRACT;
// profile nào không có ikChains thì trả [] và validateClip dùng danh sách
// tên human cũ.
function chainLimbs(profile) {
  const out = [];
  const ik = profile?.ikChains;
  if (!ik || typeof ik !== 'object') return out;
  for (const [id, ch] of Object.entries(ik)) {
    if (!ch || typeof ch !== 'object') continue;
    const bones = [ch.mid, ch.end, ch.effector].filter((n) => typeof n === 'string');
    if (!bones.length) continue;
    let kind = 'other';
    if (/^arm/i.test(id) || /wing/i.test(id)) kind = 'wrist';
    else if (/leg/i.test(id) || /front/i.test(id) || /hind/i.test(id) || /back/i.test(id)) kind = 'foot';
    else if (/tail/i.test(id)) kind = 'tail';
    out.push({ id, kind, bones, effector: ch.effector || bones[bones.length - 1] });
  }
  return out;
}

// Độ lớn Euler (độ) lớn nhất + thành phần lệch trục lớn nhất của một track.
function trackPeak(track) {
  if (!track || !Array.isArray(track.rotationsDeg)) return { mag: 0, frame: -1, values: null };
  let mag = 0;
  let frame = -1;
  let values = null;
  track.rotationsDeg.forEach((e, i) => {
    if (!Array.isArray(e)) return;
    const m = Math.hypot(e[0] || 0, e[1] || 0, e[2] || 0);
    if (m > mag) { mag = m; frame = i; values = e; }
  });
  return { mag, frame, values };
}

// validateClip(clip, profile) => {ok, flags, wristTravelM, footTravelM,
//   tailTravelM, jointRanges, frames, duration, fps, clipName, failCount, warnCount}
// flags: [{bone, frame, kind, value, limit, severity}] — kind:
//   'hinge-limit' (góc vượt hinge), 'twist' (lệch trục > 15°),
//   'limb-dead' (tay/chân đứng yên trên clip phải cử động — FAIL),
//   'time' (times không tăng), 'sample-count' (thiếu mẫu, warn).
export function validateClip(clip, profile) {
  const flags = [];
  const fail = (f) => flags.push({ ...f, severity: 'fail' });
  const warn = (f) => flags.push({ ...f, severity: 'warn' });
  const name = clip?.name ?? '(unnamed)';
  const tracks = clip?.tracks ?? {};
  const duration = clip?.duration ?? 0;
  const fps = clip?.fps ?? 30;

  // 1. Tính toàn vẹn thời gian / số mẫu.
  let frames = 0;
  for (const [bone, track] of Object.entries(tracks)) {
    const times = track?.times ?? [];
    frames = Math.max(frames, times.length);
    for (let i = 1; i < times.length; i++) {
      if (!(times[i] > times[i - 1])) {
        fail({ bone, frame: i, kind: 'time', value: times[i], limit: times[i - 1] });
        break;
      }
    }
    if (Array.isArray(track.rotationsDeg) && track.rotationsDeg.length !== times.length) {
      warn({ bone, frame: -1, kind: 'sample-count', value: track.rotationsDeg.length, limit: times.length });
    }
  }
  const expected = Math.round(duration * fps) + 1;
  if (duration > 0 && frames > 0 && Math.abs(frames - expected) > 1) {
    warn({ bone: '*', frame: -1, kind: 'sample-count', value: frames, limit: expected });
  }

  // 2. Hinge limit + twist theo profile.hinge.
  for (const joint of HINGE_JOINTS) {
    const hinge = hingeOf(profile, joint.hinge);
    if (!hinge) continue;
    const maxDeg = hinge.maxDeg ?? 180;
    const minDeg = hinge.minDeg ?? -180;
    const axisIdx = hinge.axis === 'x' ? 0 : hinge.axis === 'z' ? 2 : 1;
    for (const bone of joint.bones) {
      const track = tracks[bone];
      if (!track) continue;
      const peak = trackPeak(track);
      if (peak.mag > maxDeg || peak.mag < minDeg) {
        fail({ bone, frame: peak.frame, kind: 'hinge-limit', value: +peak.mag.toFixed(2), limit: maxDeg });
      }
      // Twist: thành phần Euler lệch khỏi trục bản lề, ngưỡng 15° (CONTRACT).
      let maxOff = 0;
      let offFrame = -1;
      (track.rotationsDeg ?? []).forEach((e, i) => {
        if (!Array.isArray(e)) return;
        const off = Math.hypot(...e.filter((_, j) => j !== axisIdx));
        if (off > maxOff) { maxOff = off; offFrame = i; }
      });
      if (maxOff > 15) {
        fail({ bone, frame: offFrame, kind: 'twist', value: +maxOff.toFixed(2), limit: 15 });
      }
    }
  }

  // 3. Limb-dead: tay/chân đứng yên trên clip phải cử động.
  // Travel gộp: danh sách tên human cũ + chuỗi chi từ profile.ikChains
  // (quadruped/bò sát/nhện không có tên upperArm_L/foot_L).
  const chains = chainLimbs(profile);
  const chainTravel = (kind) => {
    let best = 0;
    for (const c of chains) {
      if (c.kind !== kind) continue;
      best = Math.max(best, estimateLimbTravel(clip, profile, c.bones).travelM);
    }
    return best;
  };
  const armL = estimateLimbTravel(clip, profile, ['upperArm_L', 'lowerArm_L', 'hand_L']);
  const armR = estimateLimbTravel(clip, profile, ['upperArm_R', 'lowerArm_R', 'hand_R']);
  const legL = estimateLimbTravel(clip, profile, ['upperLeg_L', 'lowerLeg_L', 'foot_L']);
  const legR = estimateLimbTravel(clip, profile, ['upperLeg_R', 'lowerLeg_R', 'foot_R']);
  const wristTravelM = Math.max(armL.travelM, armR.travelM, chainTravel('wrist'));
  const footTravelM = Math.max(legL.travelM, legR.travelM, chainTravel('foot'));
  const tailTravelM = chainTravel('tail');
  // Đo thật góc khớp cuối chuỗi (không gate — xem ghi chú giới hạn ở header).
  const jointRanges = [];
  for (const c of chains) {
    const endBone = c.bones[1] || c.bones[0];
    const tr = tracks[endBone];
    if (!tr) continue;
    const r = rotationRangeDeg(tr);
    jointRanges.push({ bone: endBone, chain: c.id, kind: c.kind, rangeDeg: +r.magnitudeDeg.toFixed(2), perAxis: r.perAxis.map((v) => +v.toFixed(2)) });
  }
  const isMotion = MOTION_CLIPS.has(String(name).toLowerCase().replace(/[^a-z]/g, ''));
  if (isMotion) {
    const limbs = [
      { names: ['upperArm_L', 'lowerArm_L', 'hand_L'], travel: armL.travelM, end: 'hand_L' },
      { names: ['upperArm_R', 'lowerArm_R', 'hand_R'], travel: armR.travelM, end: 'hand_R' },
      { names: ['upperLeg_L', 'lowerLeg_L', 'foot_L'], travel: legL.travelM, end: 'foot_L' },
      { names: ['upperLeg_R', 'lowerLeg_R', 'foot_R'], travel: legR.travelM, end: 'foot_R' },
    ];
    for (const c of chains) {
      if (limbs.some((l) => l.end === c.effector)) continue;
      limbs.push({ names: c.bones, travel: estimateLimbTravel(clip, profile, c.bones).travelM, end: c.effector });
    }
    let anyTrackMoves = false;
    for (const limb of limbs) {
      const hasTrack = limb.names.some((n) => tracks[n]);
      if (!hasTrack) continue;
      const range = Math.max(...limb.names.map((n) => rotationRangeDeg(tracks[n]).magnitudeDeg));
      if (range > 0.5) anyTrackMoves = true;
      // Một chi đứng yên trong khi các chi khác cử động (tay thủ trong
      // Attack, đuôi yên trong Walk...) là cảnh báo, không FAIL.
      if (limb.travel < 0.005) {
        warn({ bone: limb.end, frame: -1, kind: 'limb-dead', value: +limb.travel.toFixed(4), limit: 0.005 });
      }
    }
    // FAIL thật chỉ khi không chi nào cử động (toàn bộ tay/chân chết).
    if (!anyTrackMoves && Object.keys(tracks).length > 0) {
      fail({ bone: 'hips', frame: -1, kind: 'limb-dead', value: 0, limit: 0.005 });
    }
  }

  const failCount = flags.filter((f) => f.severity === 'fail').length;
  return {
    ok: failCount === 0,
    flags,
    wristTravelM: +wristTravelM.toFixed(4),
    footTravelM: +footTravelM.toFixed(4),
    tailTravelM: +tailTravelM.toFixed(4),
    jointRanges,
    frames,
    duration,
    fps,
    clipName: name,
    failCount,
    warnCount: flags.length - failCount,
  };
}

// validateProfileRig(profile) => {ok, errors, warnings, boneCount,
//   duplicateNames, missingParents, badLengths, missingCore[]}
// errors: tên trùng, parent thiếu, length <= 0. warnings: thiếu xương core.
export function validateProfileRig(profile) {
  const errors = [];
  const warnings = [];
  const bones = profile?.bones ?? [];
  const names = bones.map((b) => b.name);
  const seen = new Set();
  const duplicateNames = [];
  for (const n of names) {
    if (seen.has(n)) duplicateNames.push(n);
    seen.add(n);
  }
  if (duplicateNames.length) errors.push(`duplicate bone name: ${[...new Set(duplicateNames)].join(', ')}`);
  const missingParents = [];
  for (const b of bones) {
    if (b.parent != null && !seen.has(b.parent)) missingParents.push(`${b.name} -> ${b.parent}`);
  }
  if (missingParents.length) errors.push(`missing parent: ${missingParents.join(', ')}`);
  const badLengths = bones
    .filter((b) => typeof b.lengthM === 'number' && b.lengthM <= 0)
    .map((b) => b.name);
  if (badLengths.length) errors.push(`length <= 0: ${badLengths.join(', ')}`);
  const missingCore = ['hips', 'spine', 'chest', 'neck', 'head']
    .filter((c) => !seen.has(c));
  if (missingCore.length) warnings.push(`missing core bone: ${missingCore.join(', ')}`);
  return {
    ok: errors.length === 0,
    errors,
    warnings,
    boneCount: bones.length,
    duplicateNames: [...new Set(duplicateNames)],
    missingParents,
    badLengths,
    missingCore,
  };
}

// validatePose(pose, profile) => {ok, flags, maxDeviationDeg, checkedJoints}
// pose: {boneName: {rotDeg: [rx,ry,rz], pos: [x,y,z]}}. Kiểm từng khớp bản lề
// theo profile.hinge; maxDeviationDeg = độ vượt giới hạn lớn nhất (0 nếu pass).
export function validatePose(pose, profile) {
  const flags = [];
  let maxDeviationDeg = 0;
  let checkedJoints = 0;
  for (const joint of HINGE_JOINTS) {
    const hinge = hingeOf(profile, joint.hinge);
    if (!hinge) continue;
    const maxDeg = hinge.maxDeg ?? 180;
    const axisIdx = hinge.axis === 'x' ? 0 : hinge.axis === 'z' ? 2 : 1;
    for (const bone of joint.bones) {
      const rot = pose?.[bone]?.rotDeg;
      if (!Array.isArray(rot)) continue;
      checkedJoints += 1;
      const mag = Math.hypot(rot[0] || 0, rot[1] || 0, rot[2] || 0);
      if (mag > maxDeg) {
        flags.push({ bone, frame: -1, kind: 'hinge-limit', value: +mag.toFixed(2), limit: maxDeg, severity: 'fail' });
        maxDeviationDeg = Math.max(maxDeviationDeg, mag - maxDeg);
      }
      const off = Math.hypot(...rot.filter((_, j) => j !== axisIdx));
      if (off > 15) {
        flags.push({ bone, frame: -1, kind: 'twist', value: +off.toFixed(2), limit: 15, severity: 'fail' });
        maxDeviationDeg = Math.max(maxDeviationDeg, off - 15);
      }
    }
  }
  return { ok: flags.length === 0, flags, maxDeviationDeg: +maxDeviationDeg.toFixed(2), checkedJoints };
}
