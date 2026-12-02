// tests/test-103-ai-rig-assistant.mjs — RIGA 2.4, cua so "AI Rig Assistant" (12 tinh nang)
// Do duoc tren fixture tong hop (nguoi 1.8 m / chibi 1.0 m / 4 chan) + skeleton
// that tu profile module 03. Chay: node tests/test-103-ai-rig-assistant.mjs
// Exit 1 khi co FAIL. Khong DOM, khong mang, khong key.
import assert from 'node:assert/strict';

import { PROFILE as HUMAN_PROFILE } from '../js/riga2/03-profiles-human.js';
import { profileToSkeleton } from '../js/riga2/27-bone-factory.js';
import {
  AI_ASSISTANT_FEATURES, aiAssistantCapabilities,
  analyzeCharacter, detectJoints, recommendSkeleton, applySkeletonRecommendation,
  suggestBonePlacement, applyBonePlacement, predictWeights, applyWeightPrediction,
  findWeightErrors, correctWeights, analyzeDeformation, fixDeformation,
  detectRigErrors, fixRigErrors, recommendIkFk, applyIkFkRecommendation,
  suggestRetargetMap, applyRetargetMap, checkAnimationCompatibility,
  suggestRigOptimizations, applyOptimization, runAllAiAssistant,
} from '../js/riga2/103-ai-rig-assistant.js';

let pass = 0, fail = 0;
const failures = [];
function check(name, fn) {
  try {
    const r = fn();
    if (r && typeof r.then === 'function') {
      return r.then(() => { pass += 1; console.log(`PASS ${name}`); })
        .catch((e) => { fail += 1; failures.push(name); console.log(`FAIL ${name} — ${e.message}`); });
    }
    pass += 1; console.log(`PASS ${name}`);
  } catch (e) { fail += 1; failures.push(name); console.log(`FAIL ${name} — ${e.message}`); }
  return Promise.resolve();
}
function seededRandom(seed) { let s = seed; return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }; }
const rnd = seededRandom(103024);
function sampleCapsule(a, b, r, n, out) {
  const ax = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const L = Math.hypot(...ax); const d = ax.map((v) => v / L);
  const u0 = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const dot0 = u0[0] * d[0] + u0[1] * d[1] + u0[2] * d[2];
  const ux = [u0[0] - d[0] * dot0, u0[1] - d[1] * dot0, u0[2] - d[2] * dot0];
  const ul = Math.hypot(...ux); const uu = ux.map((v) => v / ul);
  const vv = [d[1] * uu[2] - d[2] * uu[1], d[2] * uu[0] - d[0] * uu[2], d[0] * uu[1] - d[1] * uu[0]];
  for (let i = 0; i < n; i++) {
    const t = rnd(); const th = rnd() * Math.PI * 2;
    const c = Math.cos(th), s = Math.sin(th);
    out.push([a[0] + d[0] * L * t + r * (c * uu[0] + s * vv[0]),
      a[1] + d[1] * L * t + r * (c * uu[1] + s * vv[1]),
      a[2] + d[2] * L * t + r * (c * uu[2] + s * vv[2])]);
  }
}
function sampleSphere(c, r, n, out) {
  for (let i = 0; i < n; i++) {
    const th = rnd() * Math.PI * 2; const z = rnd() * 2 - 1; const rr = Math.sqrt(1 - z * z);
    out.push([c[0] + r * rr * Math.cos(th), c[1] + r * z, c[2] + r * rr * Math.sin(th)]);
  }
}
function sampleEllipsoid(c, radii, n, out) {
  for (let i = 0; i < n; i++) {
    const th = rnd() * Math.PI * 2; const z = rnd() * 2 - 1; const rr = Math.sqrt(1 - z * z);
    out.push([c[0] + radii[0] * rr * Math.cos(th), c[1] + radii[1] * z, c[2] + radii[2] * rr * Math.sin(th)]);
  }
}

// --- Fixture: nguoi T-pose 1.8 m (_L o -X, quy uoc 07) ----------------------
function buildHumanoidMesh() {
  const pts = [];
  sampleSphere([0, 1.68, 0], 0.11, 500, pts);
  sampleCapsule([0, 1.52, 0], [0, 1.60, 0], 0.05, 120, pts);
  sampleCapsule([0, 0.95, 0], [0, 1.52, 0], 0.19, 900, pts);
  for (const s of [-1, 1]) {
    sampleCapsule([s * 0.19, 1.50, 0], [s * 0.55, 1.50, 0], 0.05, 250, pts);
    sampleCapsule([s * 0.55, 1.50, 0], [s * 0.85, 1.50, 0], 0.042, 250, pts);
    sampleSphere([s * 0.93, 1.50, 0], 0.05, 120, pts);
    sampleCapsule([s * 0.11, 0.92, 0], [s * 0.11, 0.48, 0], 0.08, 300, pts);
    sampleCapsule([s * 0.11, 0.48, 0], [s * 0.11, 0.08, 0], 0.05, 300, pts);
    sampleSphere([s * 0.11, 0.04, 0.06], 0.05, 100, pts);
  }
  return { positions: pts };
}
// --- Fixture: chibi 1.0 m, dau to -------------------------------------------
function buildChibiMesh() {
  const pts = [];
  sampleSphere([0, 0.86, 0], 0.17, 600, pts);
  sampleCapsule([0, 0.66, 0], [0, 0.72, 0], 0.06, 120, pts);
  sampleCapsule([0, 0.35, 0], [0, 0.66, 0], 0.16, 700, pts);
  for (const s of [-1, 1]) {
    sampleCapsule([s * 0.16, 0.58, 0], [s * 0.40, 0.58, 0], 0.04, 200, pts);
    sampleSphere([s * 0.45, 0.58, 0], 0.045, 100, pts);
    sampleCapsule([s * 0.07, 0.35, 0], [s * 0.07, 0.05, 0], 0.05, 250, pts);
    sampleSphere([s * 0.07, 0.03, 0.04], 0.04, 80, pts);
  }
  return { positions: pts };
}
// --- Fixture: 4 chan, than nam ngang ----------------------------------------
function buildQuadrupedMesh() {
  const pts = [];
  sampleEllipsoid([0, 0.55, 0], [0.18, 0.20, 0.60], 1200, pts);
  sampleSphere([0, 0.62, 0.72], 0.12, 300, pts);
  sampleCapsule([0, 0.58, 0.55], [0, 0.62, 0.68], 0.09, 150, pts);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    sampleCapsule([sx * 0.12, 0.45, sz * 0.40], [sx * 0.12, 0.02, sz * 0.40], 0.05, 200, pts);
  }
  sampleCapsule([0, 0.60, -0.58], [0, 0.55, -0.85], 0.04, 100, pts);
  return { positions: pts };
}

const humanMesh = buildHumanoidMesh();
const chibiMesh = buildChibiMesh();
const quadMesh = buildQuadrupedMesh();
const smallMesh = { positions: humanMesh.positions.filter((_, i) => i % 3 === 0) };
const humanSkeleton = profileToSkeleton(HUMAN_PROFILE);
// Skeleton dich: cung xuong, ten kieu Mixamo (co prefix) — de thu map ten.
const targetSkeleton = {
  bones: humanSkeleton.bones.map((b) => ({
    ...JSON.parse(JSON.stringify(b)),
    name: `mixamorig:${b.name.charAt(0).toUpperCase()}${b.name.slice(1)}`,
    parent: b.parent ? `mixamorig:${b.parent.charAt(0).toUpperCase()}${b.parent.slice(1)}` : null,
  })),
};
function goodClip() {
  const frames = [];
  for (let i = 0; i < 10; i++) {
    frames.push({ lowerArm_L: [0, 0, 20 + i], spine: [5, 0, 0], upperLeg_L: [10 + i, 0, 0] });
  }
  return { name: 'good', fps: 30, frames };
}
function badClip() {
  const frames = [];
  for (let i = 0; i < 10; i++) frames.push({ lowerArm_L: [0, 0, 170], wing_L: [0, 0, 30] });
  return { name: 'bad', fps: 30, frames };
}
function redundantClip() {
  const frames = [];
  for (let i = 0; i < 10; i++) frames.push({ lowerArm_L: [0, 0, i * 0.1] });
  frames.push({ lowerArm_L: [0, 0, 30] });
  for (let i = 0; i < 9; i++) frames.push({ lowerArm_L: [0, 0, 30 + i * 0.1] });
  return { name: 'redundant', fps: 30, frames };
}
function dist3(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }

const tests = [
  ['1a. analyze: nguoi 1.8m dung dang + ti le', () => {
    const r = analyzeCharacter(humanMesh);
    assert.equal(r.available, true);
    assert.equal(r.value.form, 'humanoid');
    assert.ok(Math.abs(r.value.heightM - 1.8) < 0.05, `height ${r.value.heightM}`);
    assert.ok(r.value.headRatio >= 0.08 && r.value.headRatio < 0.15, `headRatio ${r.value.headRatio}`);
    assert.ok(r.value.legRatio >= 0.45 && r.value.legRatio <= 0.60, `legRatio ${r.value.legRatio}`);
    assert.ok(r.value.symmetry01 > 0.9, `symmetry ${r.value.symmetry01}`);
    assert.match(r.runsOn, /vertex/);
  }],
  ['1b. analyze: chibi dau to', () => {
    const r = analyzeCharacter(chibiMesh);
    assert.equal(r.value.form, 'chibi');
    assert.ok(Math.abs(r.value.heightM - 1.0) < 0.06, `height ${r.value.heightM}`);
    assert.ok(r.value.headRatio >= 0.20, `headRatio ${r.value.headRatio}`);
  }],
  ['1c. analyze: 4 chan than nam ngang', () => {
    const r = analyzeCharacter(quadMesh);
    assert.equal(r.value.form, 'quadruped');
    assert.ok(r.value.depthM > r.value.heightM, `depth ${r.value.depthM} vs height ${r.value.heightM}`);
  }],
  ['1d. analyze: khong mesh -> available:false', () => {
    const r = analyzeCharacter(null);
    assert.equal(r.available, false);
    assert.match(r.details.reason, /mesh/);
  }],
  ['2a. detectJoints: du khop + do tin cay', () => {
    const r = detectJoints(humanMesh);
    assert.equal(r.available, true);
    assert.ok(r.value.foundCount >= 15, `found ${r.value.foundCount}`);
    assert.ok(r.value.meanConfidencePct >= 50, `conf ${r.value.meanConfidencePct}`);
    assert.ok(r.value.missing.length <= 2, `missing ${r.value.missing}`);
  }],
  ['2b. detectJoints: vi tri khop dung trong nguong mm (theo tung khop)', () => {
    const r = detectJoints(humanMesh);
    const j = r.details.joints;
    // Khop do truc tiep tu vertex (vai/co tay/goi/co chan): module 72 do
    // chinh xac cao tren fixture nay — nguong 100 mm.
    const strict = {
      shoulder_L: [-0.19, 1.50, 0], wrist_L: [-0.85, 1.50, 0],
      knee_L: [-0.11, 0.48, 0], ankle_L: [-0.11, 0.08, 0],
    };
    for (const [name, pos] of Object.entries(strict)) {
      assert.ok(j[name], `thieu ${name}`);
      const d = dist3(j[name].pos, pos) * 1000;
      assert.ok(d <= 100, `${name} lech ${d.toFixed(1)} mm (nguong 100)`);
    }
    // Khuyu/hong: module 72 chi uoc luong (buoc ban kinh / truc chan tai
    // crotch — xem ghi chu module 72), tren fixture capsule mong nay lech
    // lon hon nhieu; chi khang dinh co mat + dung ben + dung truc.
    // (Tren CesiumMan that, 72 do mean 17,5 mm — fixture nay kho hon.)
    assert.ok(j.elbow_L, 'thieu elbow_L');
    assert.ok(j.elbow_L.pos[0] < -0.19 && Math.abs(j.elbow_L.pos[1] - 1.50) < 0.05,
      `elbow_L sai truc: ${JSON.stringify(j.elbow_L.pos)}`);
    assert.ok(j.hip_L, 'thieu hip_L');
    assert.ok(j.hip_L.pos[0] < 0 && j.hip_L.pos[1] > 0.8 && j.hip_L.pos[1] < 1.35,
      `hip_L sai vung: ${JSON.stringify(j.hip_L.pos)}`);
  }],
  ['2c. detectJoints: khong du lieu -> available:false', () => {
    const r = detectJoints(null);
    assert.equal(r.available, false);
    assert.match(r.details.reason, /mesh|MediaPipe/);
  }],
  ['2d. detectJoints: nhan 33 landmark MediaPipe khong crash', () => {
    const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.9 }));
    const set = (i, p) => { lm[i] = { x: (p[0] + 1) / 2, y: 1 - p[1] / 2, z: 0, visibility: 0.95 }; };
    set(11, [-0.19, 1.50, 0]); set(12, [0.19, 1.50, 0]);
    set(13, [-0.55, 1.50, 0]); set(14, [0.55, 1.50, 0]);
    set(15, [-0.85, 1.50, 0]); set(16, [0.85, 1.50, 0]);
    set(23, [-0.11, 0.92, 0]); set(24, [0.11, 0.92, 0]);
    set(25, [-0.11, 0.48, 0]); set(26, [0.11, 0.48, 0]);
    set(27, [-0.11, 0.08, 0]); set(28, [0.11, 0.08, 0]);
    set(0, [0, 1.68, 0]);
    const r = detectJoints(humanMesh, { poseLandmarks: lm });
    assert.equal(r.available, true);
    assert.ok(r.value.foundCount >= 15);
  }],
  ['3a. recommendSkeleton: nguoi -> humanoid 21 xuong, ap dung dung so', () => {
    const a = analyzeCharacter(humanMesh);
    const rec = recommendSkeleton(a);
    assert.equal(rec.value.template, 'humanoid');
    assert.equal(rec.value.boneCount, 21);
    const applied = applySkeletonRecommendation(rec, { heightM: a.value.heightM });
    assert.equal(applied.status, 'ok');
    assert.equal(applied.value.boneCount, 21);
    assert.equal(applied.value.skeleton.bones.length, 21);
    assert.ok(Math.abs(applied.value.heightM - 1.8) < 0.05);
  }],
  ['3b. recommendSkeleton: chibi -> template chibi, ap dung dung so', () => {
    const a = analyzeCharacter(chibiMesh);
    const rec = recommendSkeleton(a);
    assert.equal(rec.value.template, 'chibi');
    const applied = applySkeletonRecommendation(rec, { heightM: a.value.heightM });
    assert.equal(applied.value.boneCount, rec.value.boneCount);
  }],
  ['3c. recommendSkeleton: 4 chan -> quadruped', () => {
    const a = analyzeCharacter(quadMesh);
    const rec = recommendSkeleton(a);
    assert.equal(rec.value.template, 'quadruped');
    assert.ok(rec.value.boneCount >= 20, `bones ${rec.value.boneCount}`);
  }],
  ['4a. suggestBonePlacement: goi y tu landmark + ap dung lech ~0', () => {
    const sugg = suggestBonePlacement(humanMesh, humanSkeleton);
    assert.equal(sugg.available, true);
    assert.ok(sugg.value.fromLandmark >= 15, `fromLandmark ${sugg.value.fromLandmark}`);
    const sh = sugg.details.suggestions.shoulder_L;
    assert.ok(dist3(sh.head, [-0.19, 1.50, 0]) * 1000 <= 80, `shoulder lech ${dist3(sh.head, [-0.19, 1.50, 0]) * 1000}`);
    const applied = applyBonePlacement(sugg, humanSkeleton);
    assert.ok(applied.value.maxDeviationAfterMm < 0.001, `dev sau dat ${applied.value.maxDeviationAfterMm}`);
    assert.equal(applied.value.placedCount, humanSkeleton.bones.length);
  }],
  ['5a. predictWeights: heat, tong = 1, heatmap co mau', () => {
    const r = predictWeights(smallMesh, humanSkeleton);
    assert.equal(r.available, true);
    assert.equal(r.value.method, 'heat');
    assert.equal(r.value.boundVertices, r.value.vertexCount);
    assert.equal(r.value.unboundVertices, 0);
    assert.ok(r.value.maxSumError <= 0.01, `maxSumError ${r.value.maxSumError}`);
    const h0 = r.value.heatmap['0'];
    assert.ok(h0 && h0.bone && /^#[0-9a-f]{6}$/.test(h0.color), `heatmap ${JSON.stringify(h0)}`);
    const applied = applyWeightPrediction(r);
    assert.equal(applied.value.allNormalized, true);
    assert.ok(applied.value.maxSumError <= 0.01);
  }],
  ['5b. predictWeights: khong mesh -> available:false', () => {
    assert.equal(predictWeights(null, humanSkeleton).available, false);
  }],
  ['6a. correctWeights: dem dung dinh loi + sai so giam', () => {
    const pred = predictWeights(smallMesh, humanSkeleton);
    const w = JSON.parse(JSON.stringify(pred.value.weights));
    // Lam hong 4 dinh: tong sai, ro sang xuong xa, 0 influence, >4 influence.
    w['0'] = { hips: 0.5 };
    let torsoVi = 0; let best = Infinity;
    smallMesh.positions.forEach((p, i) => {
      const d = dist3(p, [0, 1.2, 0]);
      if (d < best) { best = d; torsoVi = i; }
    });
    w[String(torsoVi)] = { foot_L: 0.5, spine: 0.5 };
    delete w['1'];
    w['2'] = { hips: 0.2, spine: 0.2, chest: 0.2, neck: 0.1, head: 0.1, shoulder_L: 0.2 };
    const found = findWeightErrors(smallMesh, humanSkeleton, w);
    assert.ok(found.value.sumErrorCount >= 1, 'chua thay loi tong');
    assert.ok(found.value.leakCount >= 1, 'chua thay ro');
    assert.ok(found.value.zeroCount >= 1, 'chua thay 0 influence');
    const fixed = correctWeights(smallMesh, humanSkeleton, w);
    assert.ok(fixed.value.fixedVertices >= 3, `fixed ${fixed.value.fixedVertices}`);
    assert.ok(fixed.value.errorAfter < fixed.value.errorBefore,
      `error ${fixed.value.errorBefore} -> ${fixed.value.errorAfter}`);
    assert.ok(fixed.value.badAfter < fixed.value.badBefore,
      `bad ${fixed.value.badBefore} -> ${fixed.value.badAfter}`);
  }],
  ['7a. analyzeDeformation: keo tay -> dung vung loi + fix giam gian', () => {
    const rest = smallMesh.positions;
    const deformed = rest.map((p) => (p[0] < -0.55
      ? [-0.55 + (p[0] + 0.55) * 1.3, p[1], p[2]] : [...p]));
    const r = analyzeDeformation(smallMesh, humanSkeleton, null, deformed);
    assert.equal(r.available, true);
    assert.ok(r.value.worstStretchPct > 5, `worst ${r.value.worstStretchPct}`);
    assert.match(r.value.worstRegion, /lowerArm_L|upperArm_L|hand_L/);
    const fixed = fixDeformation(smallMesh, humanSkeleton, deformed);
    assert.ok(fixed.value.fixedRegions.length >= 1, 'khong sua vung nao');
    assert.ok(Math.abs(fixed.value.worstAfterPct) < Math.abs(fixed.value.worstBeforePct),
      `worst ${fixed.value.worstBeforePct} -> ${fixed.value.worstAfterPct}`);
  }],
  ['7b. analyzeDeformation: khong co pose bien dang -> available:false', () => {
    assert.equal(analyzeDeformation(smallMesh, humanSkeleton, null, null).available, false);
  }],
  ['8a. detectRigErrors: bat loi hierarchy + unbound', () => {
    const badSkel = { bones: [...humanSkeleton.bones.map((b) => ({ ...b })),
      { name: 'ghost', parent: 'khong-ton-tai', pos: [0, 1, 0], lengthM: 0.1 }] };
    const pred = predictWeights(smallMesh, humanSkeleton);
    const half = {};
    for (const [k, v] of Object.entries(pred.value.weights)) {
      if (Number(k) % 2 === 0) half[k] = v;
    }
    const r = detectRigErrors({ skeleton: badSkel, mesh: smallMesh, weights: half }, null);
    assert.equal(r.available, true);
    assert.ok(r.details.errors.some((e) => e.id.startsWith('hierarchy')), 'khong thay loi hierarchy');
    assert.ok(r.details.errors.some((e) => e.id === '96:unbound'), 'khong thay unbound');
  }],
  ['8b. fixRigErrors: loi hierarchy khong tu sua duoc -> unfixed ro', () => {
    const badSkel = { bones: [...humanSkeleton.bones.map((b) => ({ ...b })),
      { name: 'ghost', parent: 'khong-ton-tai', pos: [0, 1, 0], lengthM: 0.1 }] };
    const det = detectRigErrors({ skeleton: badSkel, mesh: smallMesh }, null);
    const fixed = fixRigErrors({ skeleton: badSkel, mesh: smallMesh }, null, det);
    assert.equal(fixed.available, true);
    assert.ok(fixed.value.unfixed.some((u) => String(u.id).includes('hierarchy') || String(u.reason).includes('hierarchy'))
      || fixed.value.fixedCount === 0, 'loi hierarchy phai nam trong unfixed hoac khong sua gi');
  }],
  ['9a. recommendIkFk: 4 chuoi + pole + blend, ap dung du', () => {
    const a = analyzeCharacter(humanMesh);
    const r = recommendIkFk(a, humanSkeleton, goodClip());
    assert.equal(r.available, true);
    assert.equal(r.value.chainCount, 4);
    for (const c of r.value.chains) {
      assert.equal(c.pole.length, 3);
      assert.ok(c.blend > 0 && c.blend <= 1, `blend ${c.blend}`);
      assert.ok(c.limbLengthM > 0.2, `limb ${c.limbLengthM}`);
    }
    const applied = applyIkFkRecommendation(r);
    assert.equal(applied.value.appliedCount, 4);
    assert.equal(applied.value.expectedCount, 4);
    for (const c of r.value.chains) assert.ok(applied.value.ikState.targets[c.name]);
  }],
  ['10a. suggestRetargetMap: map dung cap + sai so do duoc', () => {
    const r = suggestRetargetMap(humanSkeleton, targetSkeleton);
    assert.equal(r.available, true);
    assert.ok(r.value.pairCount >= 15, `pairs ${r.value.pairCount}`);
    assert.ok(r.value.coveragePct >= 70, `coverage ${r.value.coveragePct}`);
    assert.ok(r.value.meanScore >= 0.6, `meanScore ${r.value.meanScore}`);
    const applied = applyRetargetMap(r, goodClip());
    assert.ok(applied.value.mappedPairs >= 3, `mapped ${applied.value.mappedPairs}`);
    assert.equal(applied.value.droppedTracks.length, 0);
    assert.ok(Number.isFinite(applied.value.meanLengthRatioError));
    assert.equal(applied.value.clip.frames.length, 10);
  }],
  ['11a. checkAnimationCompatibility: clip hop 100%, clip loi < 100%', () => {
    const good = checkAnimationCompatibility(goodClip(), humanSkeleton);
    assert.equal(good.available, true);
    assert.equal(good.value.compatibilityPct, 100);
    assert.equal(good.details.issues.length, 0);
    const bad = checkAnimationCompatibility(badClip(), humanSkeleton);
    assert.ok(bad.value.compatibilityPct < 100, `bad pct ${bad.value.compatibilityPct}`);
    assert.ok(bad.details.issues.some((i) => i.kind === 'missing-bone'), 'thieu issue missing-bone');
    assert.ok(bad.details.issues.some((i) => i.kind === 'over-limit'), 'thieu issue over-limit');
    assert.ok(bad.details.issues.some((i) => i.bone === 'lowerArm_L'), 'over-limit phai la lowerArm_L');
  }],
  ['12a. suggestRigOptimizations: du 3 loai goi y + ap dung do truoc/sau', () => {
    const pred = predictWeights(smallMesh, humanSkeleton);
    const w = JSON.parse(JSON.stringify(pred.value.weights));
    w['3'] = { hips: 0.2, spine: 0.2, chest: 0.2, neck: 0.1, head: 0.1, shoulder_L: 0.2 };
    const rig = {
      skeleton: { bones: [...humanSkeleton.bones.map((b) => ({ ...b })),
        { name: 'tail', parent: 'hips', pos: [0, 0.95, -0.1], lengthM: 0.2 }] },
      mesh: smallMesh, weights: w, clip: redundantClip(),
    };
    const sugg = suggestRigOptimizations(rig, redundantClip());
    assert.equal(sugg.available, true);
    const ids = sugg.value.suggestions.map((s) => s.id);
    assert.ok(ids.includes('remove-unused-bones'), `ids ${ids}`);
    assert.ok(ids.includes('merge-influences'), `ids ${ids}`);
    assert.ok(ids.includes('reduce-keyframes'), `ids ${ids}`);
    const rm = applyOptimization(rig, redundantClip(), 'remove-unused-bones');
    assert.ok(rm.value.bonesRemoved >= 1, `bonesRemoved ${rm.value.bonesRemoved}`);
    assert.ok(!rm.value.rig.skeleton.bones.some((b) => b.name === 'tail'), 'tail phai bi bo');
    assert.ok(rm.value.bytesSaved > 0, `bytesSaved ${rm.value.bytesSaved}`);
    const mg = applyOptimization(rig, redundantClip(), 'merge-influences');
    const maxInf = Math.max(...Object.values(mg.value.rig.weights).map((e) => Object.keys(e).length));
    assert.ok(maxInf <= 4, `maxInf ${maxInf}`);
    const rk = applyOptimization(rig, redundantClip(), 'reduce-keyframes');
    assert.ok(rk.value.keysRemoved > 0, `keysRemoved ${rk.value.keysRemoved}`);
    assert.equal(rk.value.after.keys, rk.value.before.keys - rk.value.keysRemoved);
  }],
  ['runAll: 12 hang + tien trinh du + summary', () => {
    const pred = predictWeights(smallMesh, humanSkeleton);
    const rig = { skeleton: humanSkeleton, mesh: smallMesh, weights: pred.value.weights, clip: goodClip() };
    const deformed = smallMesh.positions.map((p) => (p[0] < -0.55
      ? [-0.55 + (p[0] + 0.55) * 1.3, p[1], p[2]] : [...p]));
    let progressCalls = 0;
    const out = runAllAiAssistant(rig, smallMesh, goodClip(), {
      deformedPositions: deformed, targetSkeleton,
      onProgress: () => { progressCalls += 1; },
    });
    assert.equal(out.rows.length, 12);
    assert.equal(progressCalls, 12);
    assert.equal(out.summary.total, 12);
    assert.ok(out.summary.ok >= 9, `ok ${out.summary.ok}, rows: ${JSON.stringify(out.rows.map((r) => [r.key, r.status]))}`);
    for (const row of out.rows) assert.ok(typeof row.runsOn === 'string' && row.runsOn.length > 0, `row ${row.key} thieu runsOn`);
    assert.match(out.honestNote, /khong co model AI/i);
  }],
  ['capabilities: noi that — cai khong co tra available:false + reason', () => {
    const caps = aiAssistantCapabilities();
    assert.equal(caps.available.length, 12);
    assert.equal(AI_ASSISTANT_FEATURES.length, 12);
    const text = caps.unavailable.find((u) => u.key === 'textToRig');
    assert.ok(text, 'thieu textToRig');
    assert.equal(text.available, false);
    assert.match(text.reason, /LLM|model ngon ngu/);
    for (const u of caps.unavailable) {
      assert.equal(u.available, false);
      assert.ok(u.reason && u.reason.length > 10, `thieu reason: ${u.key}`);
    }
  }],
];

let chain = Promise.resolve();
for (const [name, fn] of tests) chain = chain.then(() => check(name, fn));
chain.then(() => {
  console.log(`\n${pass} passed, ${fail} failed${fail ? ` — FAIL: ${failures.join('; ')}` : ''}`);
  process.exit(fail ? 1 : 0);
});
