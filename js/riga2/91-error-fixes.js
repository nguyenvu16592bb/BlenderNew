// 91-error-fixes.js — RIGA 2.4 PHA 10.3 ĐÁNH GIÁ LỖI (vượt 2.060 mục)
// Chạy hết 12 kiểm tra module 90 một lần, sửa tự động những gì có thuật
// toán thật, xuất báo cáo. ES module thuần: không DOM, không three,
// không side-effect, không fetch/localStorage. Mọi hàm trả dữ liệu MỚI,
// không mutate input (weights/clip truyền vào được deep-copy trước khi sửa).
// CHỈ sửa được thật 3 loại (có thuật toán xác định + đo lại được sau sửa):
//   (1) boneInfluence — normalize tổng weight về 1, cắt về 4 influence
//       mạnh nhất, đỉnh 0 influence gán xương gần nhất (cần bonePositions
//       + vertexPositions);
//   (2) unexpectedRotation — clamp góc từng frame về giới hạn sinh lý;
//   (3) weightLeakage — xóa influence rò rồi normalize lại.
// 9 loại còn lại KHÔNG có thuật toán sửa tự động an toàn ở tầng dữ liệu
// thuần (cần corrective shape / DQS / sửa clip bằng tay) nên chỉ trả
// hướng dẫn sửa tay (lấy từ fixHint của module 90) — không bịa sửa.
// Giới hạn thật:
// - runAllErrorChecks bỏ qua (skipped) kiểm tra nào thiếu dữ liệu đầu
//   vào, ghi rõ lý do; điểm tổng chỉ tính trên kiểm tra chạy được.
// RIGA 2.5: thêm điều kiện đủ dữ liệu vùng đo (module 90
// MIN_REGION_VERTICES_90 = 10): kiểm tra thể tích (vai/hông) skip khi
// vùng có 0 tam giác; kiểm tra xuyên tâm (gối/cổ chân) skip khi vùng có
// < 10 đỉnh — không kết luận 100% mất / 0 mm giả. weightLeakage đo trên đoạn xương
// đã kéo dài terminal (module 90 extendBoneSegments) khi có
// boneSegments; fixWeightLeakage dùng cùng luật đo để sửa/đo lại khớp
// nhau. volumeLoss trên mesh hở tối đa warn (module 90).
// - Sửa weight chỉ sửa BẢNG WEIGHT thuần, không sửa mesh/pose; sau sửa
//   phải đo lại bằng đúng hàm kiểm tra module 90 (fixAllFixable làm vậy).
// - Clamp góc xoay là sửa TRIỆU CHỨNG (góc vượt giới hạn), không sửa
//   nguyên nhân (map trục sai khi retarget) — xem fixHint kiểm tra 11.

import {
  ERROR_CHECKS_90,
  PHYSIOLOGICAL_LIMITS_90,
  MIN_REGION_VERTICES_90,
  checkShoulderCollapse,
  checkElbowPinching,
  checkWristTwist,
  checkWristTwistTotal,
  checkHipCollapse,
  checkKneePinching,
  checkAnkleDistortion,
  checkSpineStretch,
  checkVolumeLoss,
  checkMeshIntersection,
  checkWeightLeakage,
  checkUnexpectedRotation,
  checkBoneInfluence,
  normalizeWeightsInput,
  normalizeBoneSegment,
  extendBoneSegments,
  countVerticesInRegion,
  countTrianglesInRegion,
} from './90-error-checks.js';

const round2 = (v) => +v.toFixed(2);
function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function mean(nums) {
  const xs = nums.filter((n) => typeof n === 'number' && Number.isFinite(n));
  return xs.length ? round2(xs.reduce((s, v) => s + v, 0) / xs.length) : null;
}
function gradeFor(score) {
  if (score === null || score === undefined) return '—';
  if (score >= 90) return 'A';
  if (score >= 75) return 'B';
  if (score >= 60) return 'C';
  return 'D';
}

// runAllErrorChecks(rig, clip, opts): chạy hết 12 kiểm tra 1 lần.
// rig (mọi trường đều tùy chọn — thiếu thì kiểm tra đó skipped):
//   { mesh: {positions (rest), indices},
//     poses: {shoulder90, shoulder180, elbow90, elbow120, hip90, hipSquat,
//             knee90, knee120, ankle, ...} (vị trí đã deform từng tư thế),
//     regions: {shoulder: {center, axis, radius}, elbow, hip, knee,
//               ankle: {center, axis, radius, footDirRest, footDirDeformed,
//                       rotationDeg}},
//     spine: {rest: [[x,y,z],...], deformed: [[x,y,z],...]},
//     wristAngles: [deg,...] | wristTotal: {totalTwistDeg, segments},
//     volumeFrames: [positions,...] (timeline cho volumeLoss),
//     intersectionPositions: [..] (mặc định dùng mesh.positions),
//     intersectionPairs: [{regionA, regionB}, ...],
//     weights, boneNames, bonePositions, boneSegments }
// clip: {frames: [{frame, angles: {...}}]} (cũng nhận rig.clip).
// Trả {checks: [...12 kết quả (kèm skipped)], totalScore, grade,
//   passed, warned, failed, skipped, worst, summary}.
export function runAllErrorChecks(rig = {}, clip = null, opts = {}) {
  const mesh = rig.mesh || {};
  const rest = mesh.positions;
  const indices = mesh.indices || [];
  const poses = rig.poses || rig.deformed || {};
  const regions = rig.regions || {};
  const clipData = clip || rig.clip || null;
  const checks = [];
  const attempt = (id, fn) => {
    try {
      const r = fn();
      checks.push({ ...r, skipped: false });
    } catch (e) {
      const meta = ERROR_CHECKS_90.find((m) => m.id === id) || { name: id };
      checks.push({
        id, name: meta.name || id, value: null, unit: meta.unit || '',
        threshold: { warn: meta.warn ?? null, fail: meta.fail ?? null },
        severity: 'warn', score: null, badVertices: [], badBones: [],
        details: { note: `Không đủ dữ liệu để chạy kiểm tra này: ${e.message}` },
        fixHint: '',
        skipped: true,
      });
    }
  };
  const poseOf = (...names) => {
    for (const n of names) if (poses[n]) return { name: n, positions: poses[n] };
    return null;
  };
  const isVec3 = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
  // requireRegionData(region, radiusDefault, label, needTris): điều kiện
  // đủ dữ liệu vùng đo (RIGA 2.5) — throw để attempt() ghi skipped, không
  // kết luận 100% mất thể tích / 0 mm trên vùng rỗng.
  // - Kiểm tra thể tích (vai/hông, tetra fan): đơn vị dữ liệu có nghĩa
  //   là TAM GIÁC — skip khi 0 tam giác trong vùng (vùng vai fixture
  //   tốt chỉ có 4 đỉnh nhưng có 2 tam giác nên vẫn đo được, 0% mất).
  // - Kiểm tra xuyên tâm (gối/cổ chân): skip khi < 10 đỉnh trong vùng
  //   (0 đỉnh cho 0 mm "pass rỗng" trước đây).
  const requireRegionData = (region, radiusDefault, label, needTris) => {
    const r = region || {};
    if (!isVec3(r.center)) throw new Error(`cần regions.${label}.center.`);
    const radius = r.radius ?? radiusDefault;
    if (needTris) {
      const t = countTrianglesInRegion(rest, indices, r.center, radius);
      if (t === 0) throw new Error(`vùng ${label} có 0 tam giác — không đo được thể tích, xem như skipped.`);
      return;
    }
    const n = countVerticesInRegion(rest, r.center, radius);
    if (n < MIN_REGION_VERTICES_90) {
      throw new Error(`không đủ đỉnh trong vùng ${label} (${n} < ${MIN_REGION_VERTICES_90}) — không kết luận, xem như skipped.`);
    }
  };
  attempt('shoulderCollapse', () => {
    const p = poseOf('shoulder90', 'shoulder180');
    if (!p) throw new Error('cần poses.shoulder90 (hoặc shoulder180).');
    const r = regions.shoulder || {};
    requireRegionData(r, 0.15, 'shoulder', true);
    return checkShoulderCollapse(rest, p.positions, indices, r.center, {
      radius: r.radius, axis: r.axis,
      armAngleDeg: p.name === 'shoulder180' ? 180 : 90,
    });
  });
  attempt('elbowPinching', () => {
    const p = poseOf('elbow90', 'elbow120');
    if (!p) throw new Error('cần poses.elbow90 (hoặc elbow120).');
    const r = regions.elbow || {};
    return checkElbowPinching(rest, p.positions, r.center, r.axis || [0, 0, 1], {
      radius: r.radius, bendAngleDeg: p.name === 'elbow120' ? 120 : 90,
      limbDir: r.limbDir, bendDir: r.bendDir,
    });
  });
  attempt('wristTwist', () => {
    if (Array.isArray(rig.wristAngles) && rig.wristAngles.length) {
      return checkWristTwist(rig.wristAngles, { segmentNames: rig.wristSegmentNames });
    }
    if (rig.wristTotal) {
      return checkWristTwistTotal(rig.wristTotal.totalTwistDeg, rig.wristTotal.segments || 2, rig.wristTotal);
    }
    throw new Error('cần rig.wristAngles[] hoặc rig.wristTotal {totalTwistDeg, segments}.');
  });
  attempt('hipCollapse', () => {
    const p = poseOf('hip90', 'hipSquat');
    if (!p) throw new Error('cần poses.hip90 (hoặc hipSquat).');
    const r = regions.hip || {};
    requireRegionData(r, 0.18, 'hip', true);
    return checkHipCollapse(rest, p.positions, indices, r.center, {
      radius: r.radius, axis: r.axis,
      legAngleDeg: p.name === 'hipSquat' ? null : 90, pose: p.name,
    });
  });
  attempt('kneePinching', () => {
    const p = poseOf('knee90', 'knee120');
    if (!p) throw new Error('cần poses.knee90 (hoặc knee120).');
    const r = regions.knee || {};
    requireRegionData(r, 0.12, 'knee', false);
    return checkKneePinching(rest, p.positions, r.center, r.axis || [0, 0, 1], {
      radius: r.radius, bendAngleDeg: p.name === 'knee120' ? 120 : 90,
      limbDir: r.limbDir, bendDir: r.bendDir,
    });
  });
  attempt('ankleDistortion', () => {
    const p = poseOf('ankle');
    if (!p) throw new Error('cần poses.ankle.');
    const r = regions.ankle || {};
    requireRegionData(r, 0.1, 'ankle', false);
    return checkAnkleDistortion(rest, p.positions, r.center, r.axis || [0, 0, 1], {
      radius: r.radius,
      footDirRest: r.footDirRest, footDirDeformed: r.footDirDeformed,
      rotationDeg: r.rotationDeg,
    });
  });
  attempt('spineStretch', () => {
    if (!rig.spine?.rest || !rig.spine?.deformed) throw new Error('cần rig.spine {rest, deformed}.');
    return checkSpineStretch(rig.spine.rest, rig.spine.deformed, { boneNames: rig.spine.boneNames });
  });
  attempt('volumeLoss', () => {
    const p = poseOf('clipWorst', 'elbow90', 'elbow120');
    if (!p) throw new Error('cần poses.clipWorst (hoặc elbow90) để đo mất thể tích.');
    return checkVolumeLoss(rest, p.positions, indices, {
      regions: rig.volumeRegions || [],
      frames: rig.volumeFrames || null,
    });
  });
  attempt('meshIntersection', () => {
    if (!rig.intersectionPairs?.length) throw new Error('cần rig.intersectionPairs [{regionA, regionB}].');
    return checkMeshIntersection(rig.intersectionPositions || rest, indices, rig.intersectionPairs, {
      penetrationMm: opts.penetrationMm ?? rig.penetrationMm ?? 2,
    });
  });
  attempt('weightLeakage', () => {
    if (!rig.weights || !rig.bonePositions) throw new Error('cần rig.weights + rig.bonePositions.');
    return checkWeightLeakage(rig.weights, rest, rig.bonePositions, {
      boneSegments: rig.boneSegments,
      maxDistanceM: opts.maxDistanceM ?? rig.maxDistanceM ?? 0.25,
      minLeakWeight: opts.minLeakWeight ?? rig.minLeakWeight ?? 0.1,
    });
  });
  attempt('unexpectedRotation', () => {
    if (!clipData) throw new Error('cần clip {frames: [{frame, angles}]}.');
    return checkUnexpectedRotation(clipData, opts.limits || PHYSIOLOGICAL_LIMITS_90, {
      component: opts.component ?? 2,
    });
  });
  attempt('boneInfluence', () => {
    if (!rig.weights || !rig.boneNames) throw new Error('cần rig.weights + rig.boneNames.');
    return checkBoneInfluence(rig.weights, rig.boneNames, {
      maxInfluences: opts.maxInfluences ?? 4,
      tolerance: opts.tolerance ?? 0.001,
    });
  });
  const ran = checks.filter((c) => !c.skipped);
  const totalScore = mean(ran.map((c) => c.score));
  const passed = ran.filter((c) => c.severity === 'pass').length;
  const warned = ran.filter((c) => c.severity === 'warn').length;
  const failed = ran.filter((c) => c.severity === 'fail').length;
  const worst = ran.length
    ? ran.reduce((a, b) => ((b.score ?? 100) < (a.score ?? 100) ? b : a), ran[0]) : null;
  return {
    checks, totalScore, grade: gradeFor(totalScore),
    passed, warned, failed, skipped: checks.length - ran.length,
    ranCount: ran.length,
    worst: worst ? { id: worst.id, name: worst.name, severity: worst.severity, score: worst.score } : null,
    summary: `RIGA 10.3: ${passed} pass / ${warned} warn / ${failed} fail / ${checks.length - ran.length} skipped`
      + (totalScore === null ? '' : ` — điểm tổng ${totalScore}/100 (hạng ${gradeFor(totalScore)})`)
      + (worst ? ` — tệ nhất: ${worst.name} (${worst.severity}, ${worst.score} điểm)` : ''),
  };
}

// ------------------------------------------------- sửa weight (thật) ---
function nearestBone(vertexPos, bonePositions) {
  let best = null; let bestD = Infinity;
  for (const [bone, pos] of Object.entries(bonePositions)) {
    if (!Array.isArray(pos) || pos.length < 3) continue;
    const d = Math.hypot(vertexPos[0] - pos[0], vertexPos[1] - pos[1], vertexPos[2] - pos[2]);
    if (d < bestD) { bestD = d; best = bone; }
  }
  return best;
}
// fixWeightsInfluence(weights, boneNames, opts): normalize tổng về 1,
// cắt về maxInfluences xương mạnh nhất, đỉnh 0 influence gán xương gần
// nhất (cần opts.bonePositions + opts.vertexPositions).
// Trả {weights (mới), fixedVertices, normalizedVertices, trimmedVertices,
//   assignedVertices, untouchedZeroVertices}.
export function fixWeightsInfluence(weights, boneNames, opts = {}) {
  const w = normalizeWeightsInput(weights);
  const maxInfluences = opts.maxInfluences ?? 4;
  const tolerance = opts.tolerance ?? 0.001;
  if (!Array.isArray(boneNames) || !boneNames.length) throw new Error('fixWeightsInfluence: boneNames bắt buộc.');
  const out = w.map((m) => ({ ...m }));
  let fixedVertices = 0; let normalizedVertices = 0; let trimmedVertices = 0;
  let assignedVertices = 0; const untouchedZeroVertices = [];
  out.forEach((map, vi) => {
    let entries = Object.entries(map).filter(([, weight]) => weight > 0);
    if (entries.length === 0 || entries.reduce((s, [, x]) => s + x, 0) <= 0) {
      // Đỉnh 0 influence: gán xương gần nhất (nếu đủ dữ liệu).
      if (opts.bonePositions && opts.vertexPositions?.[vi]) {
        const bone = nearestBone(opts.vertexPositions[vi], opts.bonePositions);
        if (bone) { out[vi] = { [bone]: 1 }; assignedVertices++; fixedVertices++; return; }
      }
      untouchedZeroVertices.push(vi);
      return;
    }
    let changed = false;
    if (entries.length > maxInfluences) {
      entries = entries.sort((a, b) => b[1] - a[1]).slice(0, maxInfluences);
      trimmedVertices++; changed = true;
    }
    const sum = entries.reduce((s, [, x]) => s + x, 0);
    if (Math.abs(sum - 1) > tolerance) {
      entries = entries.map(([b, x]) => [b, x / sum]);
      normalizedVertices++; changed = true;
    }
    // Dọn entry weight <= 0 / làm tròn.
    const cleaned = {};
    for (const [b, x] of entries) if (x > 0) cleaned[b] = +x.toFixed(6);
    if (changed) { out[vi] = cleaned; fixedVertices++; }
  });
  return {
    weights: out, fixedVertices, normalizedVertices, trimmedVertices,
    assignedVertices, untouchedZeroVertices,
  };
}
// fixWeightLeakage(weights, vertexPositions, bonePositions, opts):
// xóa influence rò (weight ≥ minLeakWeight ở xương cách đỉnh >
// maxDistanceM — cùng luật với checkWeightLeakage), normalize lại tổng
// về 1; đỉnh mất hết influence thì gán xương gần nhất.
export function fixWeightLeakage(weights, vertexPositions, bonePositions, opts = {}) {
  const w = normalizeWeightsInput(weights);
  const maxDistanceM = opts.maxDistanceM ?? 0.25;
  const minLeakWeight = opts.minLeakWeight ?? 0.1;
  const out = w.map((m) => ({ ...m }));
  let removedInfluences = 0; const removedVertices = new Set(); let reassignedVertices = 0;
  // Cùng luật đo với checkWeightLeakage (RIGA 2.5): đo tới đoạn xương đã
  // kéo dài terminal tới extent mesh (chấp nhận cả dạng {head, tail}).
  const segments = opts.extendTerminalSegments === false
    ? (opts.boneSegments || null)
    : extendBoneSegments(opts.boneSegments, w, vertexPositions, opts);
  const segDist = (p, bone) => {
    const seg = segments ? normalizeBoneSegment(segments[bone]) : null;
    if (seg) {
      const ab = [seg[1][0] - seg[0][0], seg[1][1] - seg[0][1], seg[1][2] - seg[0][2]];
      const denom = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1;
      const t = Math.min(1, Math.max(0, ((p[0] - seg[0][0]) * ab[0] + (p[1] - seg[0][1]) * ab[1] + (p[2] - seg[0][2]) * ab[2]) / denom));
      return Math.hypot(p[0] - (seg[0][0] + ab[0] * t), p[1] - (seg[0][1] + ab[1] * t), p[2] - (seg[0][2] + ab[2] * t));
    }
    const pos = bonePositions[bone];
    if (!Array.isArray(pos)) return null;
    return Math.hypot(p[0] - pos[0], p[1] - pos[1], p[2] - pos[2]);
  };
  out.forEach((map, vi) => {
    if (!vertexPositions[vi]) return;
    let changed = false;
    for (const [bone, weight] of Object.entries({ ...map })) {
      if (!(weight >= minLeakWeight)) continue;
      const d = segDist(vertexPositions[vi], bone);
      if (d !== null && d > maxDistanceM) {
        delete out[vi][bone];
        removedInfluences++; removedVertices.add(vi); changed = true;
      }
    }
    if (!changed) return;
    const entries = Object.entries(out[vi]).filter(([, x]) => x > 0);
    if (!entries.length) {
      const bone = nearestBone(vertexPositions[vi], bonePositions);
      if (bone) { out[vi] = { [bone]: 1 }; reassignedVertices++; }
      return;
    }
    const sum = entries.reduce((s, [, x]) => s + x, 0);
    const cleaned = {};
    for (const [b, x] of entries) cleaned[b] = +(x / sum).toFixed(6);
    out[vi] = cleaned;
  });
  return {
    weights: out, removedInfluences,
    removedVertexCount: removedVertices.size, removedVertices: [...removedVertices].sort((a, b) => a - b),
    reassignedVertices,
  };
}

// ------------------------------------------------- sửa clip (thật) ---
// fixClipRotation(clip, limits, opts): clamp góc từng frame về giới hạn
// sinh lý (cùng bảng PHYSIOLOGICAL_LIMITS_90). opts {component 2}.
// Trả {clip (mới), clampedCount, clampedFrames: [{frame, bone, from, to}]}.
export function fixClipRotation(clip, limits = PHYSIOLOGICAL_LIMITS_90, opts = {}) {
  const frames = Array.isArray(clip) ? clip : (clip?.frames || null);
  if (!Array.isArray(frames) || !frames.length) throw new Error('fixClipRotation: clip cần frames[].');
  const component = opts.component ?? 2;
  const out = deepCopy(clip);
  const outFrames = Array.isArray(out) ? out : out.frames;
  let clampedCount = 0; const clampedFrames = [];
  const limitFor = (bone) => {
    const lower = String(bone).toLowerCase();
    for (const key of Object.keys(limits)) {
      if (lower.includes(key)) return limits[key];
    }
    return null;
  };
  outFrames.forEach((fr, fi) => {
    const frameNo = fr?.frame ?? fi;
    const angles = fr?.angles || fr?.pose || null;
    if (!angles) return;
    for (const [bone, raw] of Object.entries(angles)) {
      const lim = limitFor(bone);
      if (!lim) continue;
      if (typeof raw === 'number') {
        const clamped = Math.min(lim.maxDeg, Math.max(lim.minDeg, raw));
        if (clamped !== raw) {
          angles[bone] = clamped; clampedCount++;
          clampedFrames.push({ frame: frameNo, bone, fromDeg: raw, toDeg: clamped });
        }
      } else if (Array.isArray(raw) && Number.isFinite(raw[component])) {
        const clamped = Math.min(lim.maxDeg, Math.max(lim.minDeg, raw[component]));
        if (clamped !== raw[component]) {
          raw[component] = clamped; clampedCount++;
          clampedFrames.push({ frame: frameNo, bone, fromDeg: raw[component], toDeg: clamped });
        }
      }
    }
  });
  return { clip: out, clampedCount, clampedFrames };
}

// ------------------------------------------------- chạy sửa tổng ---
// fixAllFixable(results, context): results = kết quả runAllErrorChecks
// (hoặc mảng kết quả kiểm tra module 90). context = {weights, clip,
// boneNames, bonePositions, boneSegments, vertexPositions}.
// Chỉ sửa 3 loại có thuật toán thật; 9 loại còn lại trả hướng dẫn.
// Trả {fixed, unfixed, beforeScore, afterScore, weights?, clip?,
//   scoreDelta}.
export function fixAllFixable(results, context = {}) {
  const list = Array.isArray(results) ? results : (results?.checks || []);
  const byId = {};
  for (const r of list) byId[r.id] = r;
  const fixed = []; const unfixed = [];
  let weights = context.weights !== undefined ? deepCopy(context.weights) : undefined;
  let clip = context.clip !== undefined ? deepCopy(context.clip) : undefined;
  const beforeScores = []; const afterScores = [];

  const recordFixed = (id, method, before, after, detail) => {
    fixed.push({ id, method, before: { value: before.value, severity: before.severity, score: before.score }, after: { value: after.value, severity: after.severity, score: after.score }, detail });
    beforeScores.push(before.score); afterScores.push(after.score);
  };
  const recordUnfixed = (id, reason) => {
    const r = byId[id];
    unfixed.push({ id, name: r?.name || id, reason, guidance: r?.fixHint || 'Chưa có hướng dẫn sửa tay cho loại này.' });
  };

  // (1) boneInfluence — chỉ sửa khi đang lỗi (pass thì không cần sửa).
  if (byId.boneInfluence && !byId.boneInfluence.skipped && byId.boneInfluence.severity !== 'pass'
    && weights !== undefined && context.boneNames) {
    const before = byId.boneInfluence;
    const fix = fixWeightsInfluence(weights, context.boneNames, {
      bonePositions: context.bonePositions, vertexPositions: context.vertexPositions,
      maxInfluences: context.maxInfluences ?? 4, tolerance: context.tolerance ?? 0.001,
    });
    weights = fix.weights;
    const after = checkBoneInfluence(weights, context.boneNames, {
      maxInfluences: context.maxInfluences ?? 4, tolerance: context.tolerance ?? 0.001,
    });
    recordFixed('boneInfluence', 'normalize + cắt 4 influence + gán xương gần nhất cho đỉnh 0 influence', before, after, fix);
  } else if (byId.boneInfluence && !byId.boneInfluence.skipped && byId.boneInfluence.severity !== 'pass') {
    recordUnfixed('boneInfluence', 'Thiếu weights/boneNames trong context nên không sửa tự động được.');
  }
  // (2) unexpectedRotation — chỉ sửa khi đang lỗi.
  if (byId.unexpectedRotation && !byId.unexpectedRotation.skipped && byId.unexpectedRotation.severity !== 'pass'
    && clip !== undefined) {
    const before = byId.unexpectedRotation;
    const fix = fixClipRotation(clip, context.limits || PHYSIOLOGICAL_LIMITS_90, { component: context.component ?? 2 });
    clip = fix.clip;
    const after = checkUnexpectedRotation(clip, context.limits || PHYSIOLOGICAL_LIMITS_90, { component: context.component ?? 2 });
    recordFixed('unexpectedRotation', 'clamp góc từng frame về giới hạn sinh lý', before, after, fix);
  } else if (byId.unexpectedRotation && !byId.unexpectedRotation.skipped && byId.unexpectedRotation.severity !== 'pass') {
    recordUnfixed('unexpectedRotation', 'Thiếu clip trong context nên không sửa tự động được.');
  }
  // (3) weightLeakage — chỉ sửa khi đang lỗi.
  if (byId.weightLeakage && !byId.weightLeakage.skipped && byId.weightLeakage.severity !== 'pass'
    && weights !== undefined && context.bonePositions && context.vertexPositions) {
    const before = byId.weightLeakage;
    const fix = fixWeightLeakage(weights, context.vertexPositions, context.bonePositions, {
      boneSegments: context.boneSegments,
      maxDistanceM: context.maxDistanceM ?? 0.25, minLeakWeight: context.minLeakWeight ?? 0.1,
    });
    weights = fix.weights;
    const after = checkWeightLeakage(weights, context.vertexPositions, context.bonePositions, {
      boneSegments: context.boneSegments,
      maxDistanceM: context.maxDistanceM ?? 0.25, minLeakWeight: context.minLeakWeight ?? 0.1,
    });
    recordFixed('weightLeakage', 'xóa influence rò + normalize lại + gán xương gần nhất nếu mất hết influence', before, after, fix);
  } else if (byId.weightLeakage && !byId.weightLeakage.skipped && byId.weightLeakage.severity !== 'pass') {
    recordUnfixed('weightLeakage', 'Thiếu weights/bonePositions/vertexPositions trong context nên không sửa tự động được.');
  }
  // 9 loại còn lại: không sửa tự động — trả hướng dẫn.
  const NOT_AUTO_FIXABLE = {
    shoulderCollapse: 'Cần corrective shape vai / bù bulge (module 84–85) — không có thuật toán sửa tự động an toàn ở tầng dữ liệu thuần.',
    elbowPinching: 'Cần DQS hoặc corrective shape khuỷu (module 83/85) — không sửa tự động ở đây.',
    wristTwist: 'Cần chia lại xoắn qua xương twist (module 84 createTwistChain) — không sửa tự động ở đây.',
    hipCollapse: 'Cần corrective shape hông / bù bulge (module 84–85) — không sửa tự động ở đây.',
    kneePinching: 'Cần DQS hoặc corrective shape gối (module 83/85) — không sửa tự động ở đây.',
    ankleDistortion: 'Cần sửa weight bàn chân + clamp stretch (module 86) — không sửa tự động ở đây.',
    spineStretch: 'Cần stretch clamp chuỗi cột sống (module 86 applyStretchClamp) — không sửa tự động ở đây.',
    volumeLoss: 'Cần bù bulge/corrective đúng vùng mất nhiều nhất (module 84/85) — không sửa tự động ở đây.',
    meshIntersection: 'Cần sửa pose/clip để tách vùng xuyên ra — không sửa tự động ở đây.',
  };
  for (const id of Object.keys(NOT_AUTO_FIXABLE)) {
    if (byId[id] && !byId[id].skipped && byId[id].severity !== 'pass') recordUnfixed(id, NOT_AUTO_FIXABLE[id]);
  }
  const beforeScore = mean(beforeScores);
  const afterScore = mean(afterScores);
  return {
    fixed, unfixed, beforeScore, afterScore,
    scoreDelta: (beforeScore === null || afterScore === null) ? null : round2(afterScore - beforeScore),
    weights, clip,
  };
}

// ------------------------------------------------- xuất báo cáo ---
// exportErrorReport(results, opts {format 'text'|'json'}): text = báo
// cáo đọc được; json = object thuần (deep copy) để UI/lưu file dùng.
export function exportErrorReport(results, opts = {}) {
  const format = opts.format || 'text';
  const list = Array.isArray(results) ? results : (results?.checks || []);
  if (format === 'json') {
    return deepCopy(Array.isArray(results) ? { checks: results } : results);
  }
  if (format !== 'text') throw new Error(`exportErrorReport: format lạ '${format}' (text|json).`);
  const lines = [];
  const total = Array.isArray(results) ? null : results;
  lines.push('BÁO CÁO ĐÁNH GIÁ LỖI BIẾN DẠNG — RIGA 2.4 PHA 10.3 (12 kiểm tra)');
  lines.push('='.repeat(64));
  if (total?.summary) lines.push(total.summary);
  if (total?.totalScore !== undefined && total.totalScore !== null) {
    lines.push(`Điểm tổng: ${total.totalScore}/100 (hạng ${total.grade || '—'})`);
  }
  lines.push('');
  for (const c of list) {
    const status = c.skipped ? 'SKIPPED' : c.severity.toUpperCase();
    const val = c.value === null || c.value === undefined ? '—' : `${c.value} ${c.unit || ''}`.trim();
    const thr = c.threshold ? `(warn ≥ ${c.threshold.warn}, fail ≥ ${c.threshold.fail} ${c.unit || ''})` : '';
    lines.push(`[${status}] ${c.name}: ${val} ${thr}${c.score === null || c.score === undefined ? '' : ` — ${c.score} điểm`}`);
    if (c.badVertices?.length) lines.push(`    Đỉnh lỗi (${c.badVertices.length}): ${c.badVertices.slice(0, 20).join(', ')}${c.badVertices.length > 20 ? ` … +${c.badVertices.length - 20}` : ''}`);
    if (c.badBones?.length) lines.push(`    Xương lỗi (${c.badBones.length}): ${c.badBones.join(', ')}`);
    if (c.details?.note) lines.push(`    Ghi chú: ${c.details.note}`);
    if (c.fixHint) lines.push(`    Sửa: ${c.fixHint}`);
  }
  if (total?.worst) lines.push(`\nTệ nhất: ${total.worst.name} (${total.worst.severity}, ${total.worst.score} điểm).`);
  return lines.join('\n');
}
