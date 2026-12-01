// 52-profile-fixes.js — RIGA 2.2 (nhóm B)
// PATCH DỮ LIỆU cho profile/clip cũ — KHÔNG sửa file 03–06 hay 13–17.
// ES module thuần: không DOM, không import three, không import module khác,
// không mutate input (mọi hàm trả bản copy mới).
//
// ÁP PATCH Ở ĐÂU (xem thêm PATCH_POINTS ở cuối file):
//   const quad = fixQuadrupedRest(getProfile()).profile;          // sau getProfile()
//   const rep  = fixNonhumanFrontLegHinge(getReptileProfile()).profile;
//   const clip = fixFrontLegClipTrack(buildGallopClip(quad), quad).clip;
//   const walk = solveGroundContact(buildWalkClip(human), human); // module 51,
//          // profile truyền vào 51 nên là profile ĐÃ fix rest (nếu chân rest chìm).
//
// 1) fixQuadrupedRest(profile): bàn chân sau quadruped chìm 5 cm ở rest
//    (hips 0.85 − 0.05 − 0.45 − 0.40 = −0.05 m). Nâng +0,05 m bằng cách
//    dời gốc chuỗi chân sau (hindUpperLeg_*.pos[1] += delta) — giữ nguyên
//    mọi độ dài đoạn xương (offset khớp gối/cổ chân không đổi), không đụng
//    tới hips/spine/chân trước. Đo bằng cộng dồn offset dọc chuỗi.
// 2) fixNonhumanFrontLegHinge(profile, clip?): DẤU GẬP KHỚP CHÂN TRƯỚC.
//    QUYẾT ĐỊNH — dấu DƯƠNG (rx +), thống nhất với chân sau:
//    - Profile cũ (04 sói / 06 bò sát) ghi frontLowerLeg minDeg −130/−120,
//      maxDeg 0 — tức chỉ cho gập rx âm.
//    - Clip thực tế (16 Gallop/WalkQuadruped/Pounce, 17 ReptileSlither) gập
//      chân trước bằng rx DƯƠNG: Gallop frontLowerLeg −2°..+42°, Slither
//      0°..+12° — vượt maxDeg 0 của profile tới 42° (xem measureFrontLegHinge).
//    - Giải phẫu: khuỷu trước là khớp tương đồng với gối sau (stifle); cả
//      hai gập đều đưa bàn chân về phía SAU (−Z). Với quy ước Euler XYZ của
//      CONTRACT (chân dọc −Y, rx dương đưa bàn chân về −Z), cả hai khớp
//      đều gập rx DƯƠNG. Profile cũ ghi dấu âm cho chân trước là SAI;
//      clip mới là đúng. Vì vậy patch LẬT profile về [0, +|minDeg|]
//      (sói [0,130], bò sát [0,120]) — giữ nguyên biên độ, chỉ đổi dấu —
//      và hàm fixFrontLegClipTrack lật/clamp track clip nào còn dùng dấu cũ.
//    - Chân sau KHÔNG đổi: hind đã là [0,130]/[0,120] ở cả profile lẫn clip.

function clone(v) { return JSON.parse(JSON.stringify(v)); }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

export const FRONT_LEG_HINGE_SIGN = 1; // +1 = gập rx dương (bàn chân về −Z)
export const FRONT_LEG_HINGE_DECISION =
  'Khớp chân trước non-human gập rx DƯƠNG (0..+130° sói, 0..+120° bò sát), ' +
  'cùng dấu với gối sau: khuỷu trước tương đồng gối sau, cả hai đưa bàn chân ' +
  'về phía sau (−Z) khi gập; clip thực tế (Gallop −2..+42°, Slither 0..+12°) ' +
  'đã dùng dấu này, profile cũ ghi [−130,0]/[−120,0] là sai dấu.';

// ---- Đo vị trí rest (xoay 0) của 1 xương: cộng dồn pos dọc chuỗi parent. ----
export function restPositionOf(profile, boneName) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('restPositionOf: cần 1 profile hợp lệ.');
  const byName = new Map(profile.bones.map((b) => [b.name, b]));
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

// Tìm chuỗi chân sau: ưu tiên profile.ikChains leg_BL/leg_BR (mid/end/effector),
// fallback tên hindUpperLeg_*/hindLowerLeg_*/hindFoot_*.
export function hindLegChains(profile) {
  const chains = [];
  const bones = new Set((profile.bones || []).map((b) => b.name));
  const ik = profile.ikChains || {};
  for (const [id, ch] of Object.entries(ik)) {
    if (!/^leg_B/i.test(id) && !/hind/i.test(id)) continue;
    if (!ch || typeof ch !== 'object' || !ch.mid || !bones.has(ch.mid)) continue;
    chains.push({ id, upper: ch.mid, lower: ch.end || null, foot: ch.effector || null });
  }
  if (chains.length) return chains;
  for (const b of profile.bones || []) {
    const m = /^hindUpperLeg_(.+)$/.exec(b.name);
    if (!m) continue;
    const s = m[1];
    chains.push({
      id: `hind_${s}`, upper: b.name,
      lower: bones.has(`hindLowerLeg_${s}`) ? `hindLowerLeg_${s}` : null,
      foot: bones.has(`hindFoot_${s}`) ? `hindFoot_${s}` : null,
    });
  }
  return chains;
}

export function frontLegChains(profile) {
  const chains = [];
  const bones = new Set((profile.bones || []).map((b) => b.name));
  const ik = profile.ikChains || {};
  for (const [id, ch] of Object.entries(ik)) {
    if (!/^leg_F/i.test(id) && !/front/i.test(id)) continue;
    if (!ch || typeof ch !== 'object' || !ch.mid || !bones.has(ch.mid)) continue;
    chains.push({ id, upper: ch.mid, lower: ch.end || null, foot: ch.effector || null });
  }
  if (chains.length) return chains;
  for (const b of profile.bones || []) {
    const m = /^frontUpperLeg_(.+)$/.exec(b.name);
    if (!m) continue;
    const s = m[1];
    chains.push({
      id: `front_${s}`, upper: b.name,
      lower: bones.has(`frontLowerLeg_${s}`) ? `frontLowerLeg_${s}` : null,
      foot: bones.has(`frontFoot_${s}`) ? `frontFoot_${s}` : null,
    });
  }
  return chains;
}

// Đo bàn chân sau ở rest: [{chainId, foot, restY}].
export function measureHindFootRest(profile) {
  const out = [];
  for (const ch of hindLegChains(profile)) {
    if (!ch.foot) continue;
    out.push({ chainId: ch.id, foot: ch.foot, restY: +restPositionOf(profile, ch.foot)[1].toFixed(5) });
  }
  return out;
}

// ---- 5) fixQuadrupedRest ----
// Nâng bàn chân sau về targetY (mặc định 0 = mặt đất) bằng cách dời gốc
// chuỗi chân sau lên delta = targetY − restY (áp vào upper.pos[1]).
// Trả {profile, before:[{chainId,foot,restY}], after:[...], deltaM, changed,
//   warnings[]}. Không mutate profile gốc; delta ≈ 0 thì trả copy y hệt.
export function fixQuadrupedRest(profile, { targetY = 0 } = {}) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('fixQuadrupedRest: cần 1 profile hợp lệ.');
  const out = clone(profile);
  const before = measureHindFootRest(profile);
  const warnings = [];
  if (!before.length) {
    return { profile: out, before, after: before, deltaM: 0, changed: false, warnings: ['fixQuadrupedRest: profile không có chuỗi chân sau (hind) — không đổi gì.'] };
  }
  // Mỗi chuỗi có thể chìm khác nhau (sói −0.05, bò sát −0.02): dời riêng từng
  // chuỗi theo delta của chính nó để mọi bàn chân sau cùng về targetY.
  const byName = new Map(out.bones.map((b) => [b.name, b]));
  let maxDelta = 0;
  for (const ch of hindLegChains(out)) {
    if (!ch.foot || !ch.upper) continue;
    const restY = restPositionOf(out, ch.foot)[1];
    const delta = targetY - restY;
    if (Math.abs(delta) < 1e-9) continue;
    byName.get(ch.upper).pos[1] += delta;
    maxDelta = Math.max(maxDelta, Math.abs(delta));
  }
  const after = measureHindFootRest(out);
  // Cảnh báo nếu chân trước cũng chìm (ngoài phạm vi patch này).
  for (const ch of frontLegChains(out)) {
    if (!ch.foot) continue;
    const y = restPositionOf(out, ch.foot)[1];
    if (y < targetY - 1e-9) warnings.push(`chân trước ${ch.foot} rest y=${y.toFixed(3)} m vẫn dưới mặt đất (patch này chỉ sửa chân sau).`);
  }
  return {
    profile: out, before, after,
    deltaM: +Math.max(...before.map((b, i) => Math.abs(targetY - b.restY)), 0).toFixed(5),
    changed: maxDelta > 1e-9,
    warnings,
  };
}

// ---- 6) Dấu gập khớp chân trước ----
// Đo mâu thuẫn: range rx của track frontLowerLeg_* trong clip so với
// [minDeg,maxDeg] của xương đó trong profile.
// Trả {bone, clipMin, clipMax, profileMin, profileMax, consistent,
//   violationDeg} — violationDeg = độ vượt lớn nhất khỏi [min,max] (0 nếu khớp).
export function measureFrontLegHinge(clip, profile) {
  if (!clip || !clip.tracks) throw new Error('measureFrontLegHinge: cần 1 clip thuần.');
  if (!profile || !Array.isArray(profile.bones)) throw new Error('measureFrontLegHinge: cần 1 profile hợp lệ.');
  const byName = new Map(profile.bones.map((b) => [b.name, b]));
  const out = [];
  for (const ch of frontLegChains(profile)) {
    const lower = ch.lower;
    if (!lower) continue;
    const track = clip.tracks[lower];
    const bone = byName.get(lower);
    if (!track || !bone) continue;
    const vals = track.rotationsDeg.map((r) => r[0]);
    const clipMin = Math.min(...vals);
    const clipMax = Math.max(...vals);
    const pMin = bone.minDeg ?? -Infinity;
    const pMax = bone.maxDeg ?? Infinity;
    const violationDeg = Math.max(0, pMin - clipMin, clipMax - pMax);
    out.push({
      bone: lower, clipMin: +clipMin.toFixed(3), clipMax: +clipMax.toFixed(3),
      profileMin: pMin, profileMax: pMax,
      consistent: violationDeg <= 1e-9, violationDeg: +violationDeg.toFixed(3),
    });
  }
  return out;
}

// Lật dấu hinge chân trước trong PROFILE về dấu thống nhất (+1):
// frontLowerLeg_* minDeg/maxDeg [−130,0] → [0,+130] (giữ biên độ |minDeg|),
// hinge.elbowFront + hinge.elbow cũng lật theo. Chân sau không đổi.
export function fixNonhumanFrontLegHinge(profile) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('fixNonhumanFrontLegHinge: cần 1 profile hợp lệ.');
  const out = clone(profile);
  const byName = new Map(out.bones.map((b) => [b.name, b]));
  const changedBones = [];
  const before = [];
  const after = [];
  for (const ch of frontLegChains(out)) {
    const bone = ch.lower ? byName.get(ch.lower) : null;
    if (!bone) continue;
    const oldMin = bone.minDeg ?? 0;
    const oldMax = bone.maxDeg ?? 0;
    before.push({ bone: bone.name, minDeg: oldMin, maxDeg: oldMax });
    if (oldMin < 0 && oldMax <= 0) {
      // Dấu cũ (âm): lật thành [0, |minDeg|].
      bone.minDeg = 0;
      bone.maxDeg = Math.abs(oldMin);
      changedBones.push(bone.name);
    } else if (oldMin < 0) {
      // Khoảng lệch dấu (vd [−30,120]): thu về [0,maxDeg] theo dấu đã quyết.
      bone.minDeg = 0;
      changedBones.push(bone.name);
    }
    after.push({ bone: bone.name, minDeg: bone.minDeg, maxDeg: bone.maxDeg });
  }
  const hingeBefore = clone(out.hinge || {});
  if (out.hinge) {
    for (const key of ['elbowFront', 'elbow']) {
      const h = out.hinge[key];
      if (h && typeof h.minDeg === 'number' && typeof h.maxDeg === 'number') {
        if (h.minDeg < 0 && h.maxDeg <= 0) { h.minDeg = 0; h.maxDeg = Math.abs(hingeBefore[key].minDeg); }
        else if (h.minDeg < 0) { h.minDeg = 0; }
      }
    }
  }
  return {
    profile: out, sign: FRONT_LEG_HINGE_SIGN, decision: FRONT_LEG_HINGE_DECISION,
    changedBones, before, after,
    hingeBefore, hingeAfter: clone(out.hinge || {}),
    changed: changedBones.length > 0,
  };
}

// Sửa CLIP theo dấu đã quyết: track frontLowerLeg_* nào còn dùng dấu cũ
// (trung bình rx < 0) thì LẬT dấu (nhân −1); sau đó clamp mọi giá trị vào
// [minDeg,maxDeg] của profile ĐÃ fix (clip hiện tại chỉ lệch −2° dưới 0 ở
// Gallop — clamp tối đa 2°). Trả {clip, flippedBones, clampedFrames,
// maxClampDeg, measurements}. Không mutate clip gốc.
export function fixFrontLegClipTrack(clip, profile) {
  if (!clip || !clip.tracks) throw new Error('fixFrontLegClipTrack: cần 1 clip thuần.');
  if (!profile || !Array.isArray(profile.bones)) throw new Error('fixFrontLegClipTrack: cần 1 profile hợp lệ.');
  const out = clone(clip);
  const byName = new Map(profile.bones.map((b) => [b.name, b]));
  const flippedBones = [];
  let clampedFrames = 0;
  let maxClampDeg = 0;
  for (const ch of frontLegChains(profile)) {
    const lower = ch.lower;
    const track = lower ? out.tracks[lower] : null;
    const bone = lower ? byName.get(lower) : null;
    if (!track || !bone) continue;
    const vals = track.rotationsDeg.map((r) => r[0]);
    const mean = vals.reduce((s, v) => s + v, 0) / Math.max(vals.length, 1);
    if (mean < 0) {
      // Dấu cũ: lật toàn bộ track.
      for (const r of track.rotationsDeg) r[0] = -r[0];
      flippedBones.push(lower);
    }
    const lo = bone.minDeg ?? -Infinity;
    const hi = bone.maxDeg ?? Infinity;
    for (const r of track.rotationsDeg) {
      const c = clamp(r[0], lo, hi);
      if (c !== r[0]) {
        clampedFrames += 1;
        maxClampDeg = Math.max(maxClampDeg, Math.abs(c - r[0]));
        r[0] = +c.toFixed(4);
      }
    }
  }
  return {
    clip: out, flippedBones, clampedFrames, maxClampDeg: +maxClampDeg.toFixed(4),
    measurements: measureFrontLegHinge(out, profile),
  };
}

// Tiện ích: áp cả 2 patch profile + patch clip trong 1 lần.
// Trả {profile, clip (null nếu không truyền clip), report}.
export function applyProfileFixes(profile, clip = null) {
  const rest = fixQuadrupedRest(profile);
  const hinge = fixNonhumanFrontLegHinge(rest.profile);
  let clipFix = null;
  if (clip) clipFix = fixFrontLegClipTrack(clip, hinge.profile);
  return {
    profile: hinge.profile,
    clip: clipFix ? clipFix.clip : null,
    report: {
      hindRest: { before: rest.before, after: rest.after, deltaM: rest.deltaM, changed: rest.changed },
      frontHinge: { sign: hinge.sign, changedBones: hinge.changedBones, before: hinge.before, after: hinge.after, hingeBefore: hinge.hingeBefore, hingeAfter: hinge.hingeAfter },
      clip: clipFix ? { flippedBones: clipFix.flippedBones, clampedFrames: clipFix.clampedFrames, maxClampDeg: clipFix.maxClampDeg, measurements: clipFix.measurements } : null,
      warnings: [...(rest.warnings || [])],
    },
  };
}

// Nơi áp patch (để trang web / vòng sau nối đúng chỗ — KHÔNG tự chạy):
export const PATCH_POINTS = {
  fixQuadrupedRest: 'Sau getProfile()/getReptileProfile(), TRƯỚC khi build clip / FK / solveGroundContact (module 51) — profile đã fix mới đưa vào clip builder.',
  fixNonhumanFrontLegHinge: 'Sau getProfile()/getReptileProfile(), cùng lúc với fixQuadrupedRest — profile đã fix mới đưa vào validateClip (module 20) và clip builder.',
  fixFrontLegClipTrack: 'Sau khi build clip bằng module 16/17 (Gallop/Pounce/WalkQuadruped/ReptileSlither), TRƯỚC khi phát/validate clip đó.',
  applyProfileFixes: 'Một lần duy nhất khi nạp profile + clip: applyProfileFixes(profile, clip) rồi dùng profile/clip trả về cho mọi bước sau.',
};
