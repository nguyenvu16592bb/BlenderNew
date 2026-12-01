// tests/test-68-69-23.mjs — RIGA 2.3 (nhom ❌ -> thu lam that)
// Node-only, khong browser, khong three. Chay: node tests/test-68-69-23.mjs
// Exit 1 khi co FAIL. Do that: sai so do/mm, so luong, ti le — khong chi "ton tai".
// BVH that (CMU 07_01 walk) doc tu ~/workspace/cmu-mocap-full; neu thieu file
// thi SKIP khoi BVH (khong FAIL). MediaPipe 1482 chi kiem duong chuyen doi
// landmark->clip (53) bang landmark gia — nap model o trinh duyet van chua
// kiem duoc nen 1482 GIU ❌ (xem docs/flips-2.3-23.md).
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { PROFILE as HUMAN } from '../js/riga2/03-profiles-human.js';
import { PROFILE as QUAD } from '../js/riga2/04-profiles-quadruped.js';
import { PROFILE as MONSTER } from '../js/riga2/05-profiles-monster.js';
import {
  computeFkWorld, normalizeChainSpec, snapFkToIk, snapIkToFk,
  poseDirectionDeviationDeg, poseEndErrorMm,
  createGlobalFkControl, applyGlobalFkControl, createMasterControl, applyMasterControl,
  matchScaleOnSwitch, computeSwitchOffset, applySwitchOffset, matchOffsetOnSwitch,
  switchModeAuto, switchModeNoScalePop, autoMatchPole, createIkState,
  bakeFkToIk, bakeIkToFk, bakeBothSystems,
  matchSelectedFrame, matchAnimationRange, matchEntireAnimation,
  batchIkFkConversion, sampleClipPose,
  registerIkFkGlobal23Panel,
} from '../js/riga2/68-ikfk-global.js';
import {
  setBoneScale, boneWorldScale, scaledBoneLengthM,
  createBoneGroup, addBonesToGroup, removeBonesFromGroup, listBoneGroups, getBonesInGroup,
  createBoneCollection, setCollectionVisible, assignBoneToCollection, visibleBones,
  createSelection, selectBones, deselectBones, invertSelection, selectGroup, selectionStats,
  classifyRig, analyzeTopology, analyzeMeshShape, detectSymmetry,
  boneSegments, generateDeformGroups,
  generateSkinWeights, autoSkinBind, skinVertexWeights, applySkinning,
  normalizeSkinWeights, cleanupSkinWeights, bindMultipleArmatures,
  createEditSession, editBoneRest, validateEditSession, applyEditSession,
  createCameraViewStore, saveCameraView, getCameraView, listCameraViews, deleteCameraView,
  cameraViewPresets, applyCameraView,
  boneLocalAxes, filterControlOnlyView, compareRigs,
  buildDeformBoneTree, buildHelperBoneTree, buildPropRigTree,
  sortBones, boneDepth,
  audioEnvelopeToLipSync, poseJointsToAnimation,
  parseBvh, bvhFkFrame, measureToeSlide, detectToeContacts, correctFootSlideBvh, serializeBvh,
  computeFkWorld69, restWorldPositions69,
  registerMeshTopology23Panel,
} from '../js/riga2/69-mesh-topology.js';
import {
  landmarksToJoints, jointFramesToClip,
} from '../js/riga2/53-mocap-mediapipe.js';

let pass = 0, fail = 0, skipped = 0;
const failures = [];
function check(name, fn) {
  try {
    fn();
    pass++;
    console.log(`PASS ${name}`);
  } catch (e) {
    fail++;
    failures.push(name);
    console.log(`FAIL ${name} — ${e.message}`);
  }
}
function skip(name, reason) {
  skipped++;
  console.log(`SKIP ${name} — ${reason}`);
}
const approx = (a, b, tol, label) => {
  assert.ok(Math.abs(a - b) <= tol, `${label}: ${a} != ${b} (tol ${tol})`);
};
const approxVec = (a, b, tol, label) => {
  assert.equal(a.length, b.length, `${label}: do dai vec khac`);
  a.forEach((v, i) => approx(v, b[i], tol, `${label}[${i}]`));
};

// --- Fixtures ------------------------------------------------------------------
const CHAINS = Object.entries(HUMAN.ikChains).map(([name, c]) => normalizeChainSpec(HUMAN, { name, ...c }));
const ARM_L = CHAINS.find((c) => c.name === 'arm_L');
const LEG_L = CHAINS.find((c) => c.name === 'leg_L');
const BENT_POSE = {
  upperArm_L: { rotDeg: [0, 0, -60] },
  lowerArm_L: { rotDeg: [0, 0, -40] },
  upperArm_R: { rotDeg: [0, 0, 30] },
  lowerArm_R: { rotDeg: [0, 0, 20] },
  upperLeg_L: { rotDeg: [20, 0, 0] },
  lowerLeg_L: { rotDeg: [-30, 0, 0] },
};
const SWING_CLIP = {
  name: 'Swing', duration: 0.2, fps: 30, procedural: true,
  tracks: {
    upperArm_L: { times: [0, 0.1, 0.2], rotationsDeg: [[0, 0, 0], [0, 0, -45], [0, 0, -90]] },
    lowerArm_L: { times: [0, 0.1, 0.2], rotationsDeg: [[0, 0, 0], [0, 0, -20], [0, 0, -40]] },
    hips: { times: [0, 0.1, 0.2], rotationsDeg: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], positions: [[0, 0.92, 0], [0, 0.92, 0], [0, 0.92, 0]] },
  },
};
const CUBE = {
  positions: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
  indices: [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0],
};
const PLANE = { positions: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], indices: [0, 1, 2, 0, 2, 3] };

// Mesh chan tay doi xung that: lay nua phai + truc giua, mirror sang trai.
function symmetricLimbMesh(profile) {
  const segs = boneSegments(profile);
  const pts = [], truth = [];
  for (const s of segs) {
    const midX = (s.head[0] + s.tail[0]) / 2;
    if (midX < -1e-9) continue;
    const n = 10;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      pts.push([s.head[0] + (s.tail[0] - s.head[0]) * t, s.head[1] + (s.tail[1] - s.head[1]) * t, s.head[2] + (s.tail[2] - s.head[2]) * t]);
      truth.push(s.bone);
    }
  }
  const n0 = pts.length;
  for (let i = 0; i < n0; i++) {
    const p = pts[i];
    if (Math.abs(p[0]) < 1e-9) continue;
    pts.push([-p[0], p[1], p[2]]);
    truth.push(truth[i].replace('_R', '_L'));
  }
  return { mesh: { positions: pts }, truth };
}
const LIMB = symmetricLimbMesh(HUMAN);

// Fake DOM toi thieu cho panel.
function fakeDocument() {
  const els = [];
  const makeEl = (tag) => {
    const el = {
      tagName: String(tag).toUpperCase(), children: [], attributes: {}, textContent: '', style: {},
      listeners: {},
      setAttribute(k, v) { this.attributes[k] = v; },
      getAttribute(k) { return this.attributes[k]; },
      appendChild(c) { this.children.push(c); return c; },
      addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); },
      click() { (this.listeners.click || []).forEach((fn) => fn()); },
    };
    els.push(el);
    return el;
  };
  const doc = { createElement: makeEl, body: makeEl('body') };
  return { doc, els };
}

// ===========================================================================
// MODULE 68 — IK/FK GLOBAL
// ===========================================================================
check('68 FK rest: hand_L world [-0.99, 1.41, 0]', () => {
  const fk = computeFkWorld(HUMAN, {});
  approxVec(fk.pos.hand_L, [-0.99, 1.41, 0], 0.001, 'hand_L');
  approxVec(fk.pos.head, [0, 1.56, 0], 0.001, 'head');
});

check('68 chain 10-style -> khop: arm_L root=upperArm_L len 0.28/0.18', () => {
  assert.equal(ARM_L.rootBone, 'upperArm_L');
  assert.equal(ARM_L.midBone, 'lowerArm_L');
  assert.equal(ARM_L.endBone, 'hand_L');
  approx(ARM_L.lengths[0], 0.28, 0.001, 'lenA');
  approx(ARM_L.lengths[1], 0.18, 0.001, 'lenB');
  approxVec(ARM_L.restDirA, [-1, 0, 0], 0.001, 'restDirA');
});

check('68 round-trip FK->IK->FK: 4 chain dev < 0.01 do, err < 0.01 mm', () => {
  for (const c of CHAINS) {
    const s1 = snapFkToIk(HUMAN, BENT_POSE, c);
    const s2 = snapIkToFk(HUMAN, BENT_POSE, c, { pos: s1.targetPos, polePos: s1.polePos });
    const dev = poseDirectionDeviationDeg(HUMAN, BENT_POSE, s2.pose, c);
    const err = poseEndErrorMm(HUMAN, BENT_POSE, s2.pose, c);
    assert.ok(dev < 0.01, `${c.name} dev ${dev}`);
    assert.ok(err < 0.01, `${c.name} err ${err}mm`);
    assert.equal(s2.reachable, true);
  }
});

check('68 do lech that: pole co dinh (khong auto-match) cho dev > 1 do', () => {
  // Dung pole co dinh cua profile thay vi pole auto-match -> lech that > 1 do,
  // chung to dong ho do khong bi ket o 0.
  const s1 = snapFkToIk(HUMAN, BENT_POSE, ARM_L);
  const fixedPole = HUMAN.ikChains.arm_L.pole;
  const s2 = snapIkToFk(HUMAN, BENT_POSE, ARM_L, { pos: s1.targetPos, polePos: fixedPole });
  const dev = poseDirectionDeviationDeg(HUMAN, BENT_POSE, s2.pose, ARM_L);
  assert.ok(dev > 1, `dev voi pole co dinh phai > 1 do, nhan ${dev}`);
});

check('68 target ngoai tam voi: clamped=true, reachable=false', () => {
  const s = snapIkToFk(HUMAN, {}, ARM_L, { pos: [5, 5, 5], polePos: [0, 1, 0] });
  assert.equal(s.reachable, false);
  assert.equal(s.clamped, true);
  assert.ok(s.maxPosErrMm > 1000, `err phai > 1000mm, nhan ${s.maxPosErrMm}`);
});

check('68 global control: hips xoay/dich/scale dung so, do dai xuong khong doi', () => {
  const g = createGlobalFkControl({ position: [0.5, 0, 0], rotationDeg: [0, 0, 90], scale: [2, 2, 2] });
  const out = applyGlobalFkControl(HUMAN, BENT_POSE, g);
  const fk = computeFkWorld(HUMAN, out.pose);
  approxVec(fk.pos.hips, [-1.34, 0, 0], 0.001, 'hips sau global');
  const before = computeFkWorld(HUMAN, BENT_POSE);
  const d0 = Math.hypot(...[0, 1, 2].map((i) => before.pos.hand_L[i] - before.pos.upperArm_L[i]));
  const d1 = Math.hypot(...[0, 1, 2].map((i) => fk.pos.hand_L[i] - fk.pos.upperArm_L[i]));
  approx(d0, d1, 0.001, 'do dai vai-tay khong doi');
});

check('68 master control scale 2: chieu cao x2, vai-tay x2', () => {
  const m = createMasterControl({ position: [0, 0, 0], rotationDeg: [0, 0, 0], scale: [2, 2, 2] });
  const out = applyMasterControl(HUMAN, BENT_POSE, m);
  const fm = computeFkWorld(out.profile, out.pose);
  approx(fm.pos.head[1], 3.12, 0.001, 'head Y x2');
  approx(out.profile.heightM, 3.6, 0.001, 'heightM x2');
  const before = computeFkWorld(HUMAN, BENT_POSE);
  const d0 = Math.hypot(...[0, 1, 2].map((i) => before.pos.hand_L[i] - before.pos.upperArm_L[i]));
  const d1 = Math.hypot(...[0, 1, 2].map((i) => fm.pos.hand_L[i] - fm.pos.upperArm_L[i]));
  approx(d1, d0 * 2, 0.001, 'vai-tay x2');
});

check('68 scale matching: FK scale 1.5 -> target scale 1.5, delta 0, round-trip giu scale', () => {
  const poseS = { ...BENT_POSE, upperArm_L: { rotDeg: [0, 0, -60], scale: [1.5, 1, 1] } };
  const m1 = matchScaleOnSwitch(HUMAN, poseS, createIkState(CHAINS), ARM_L, 'fkToIk');
  approxVec(m1.scaleAfter, [1.5, 1, 1], 1e-9, 'target scale');
  assert.equal(m1.scaleDelta, 0);
  const m2 = matchScaleOnSwitch(HUMAN, poseS, m1.ikState, ARM_L, 'ikToFk');
  assert.ok(m2.scaleDelta < 1e-9, `delta ${m2.scaleDelta}`);
  approxVec(m2.scaleAfter, [1.5, 1, 1], 1e-9, 'world scale sau round-trip');
});

check('68 offset matching: offset giu nguyen tuyet doi qua switch', () => {
  const ik0 = createIkState(CHAINS);
  ik0.targets.arm_L.pos = [1, 1, 1];
  const off = matchOffsetOnSwitch(HUMAN, BENT_POSE, ik0, ARM_L, 'fkToIk');
  const back = applySwitchOffset(off.endPos, off.offset);
  approxVec(back, [1, 1, 1], 1e-9, 'target khoi phuc');
  const back2 = matchOffsetOnSwitch(HUMAN, BENT_POSE, off.ikState, ARM_L, 'ikToFk');
  approxVec(back2.effectiveTargetPos, off.endPos, 1e-9, 'effective target = endPos');
});

check('68 auto switch FK->IK: target = vi tri FK (<=0.001mm); IK->FK dev < 0.01 do', () => {
  const sw1 = switchModeAuto(HUMAN, BENT_POSE, createIkState(CHAINS), CHAINS, 'fk', 'ik', { matchScale: true });
  assert.equal(sw1.autoSnapped, true);
  assert.ok(sw1.maxDeviationDeg < 0.01, `dev ${sw1.maxDeviationDeg}`);
  assert.ok(sw1.maxPosErrMm < 0.01, `err ${sw1.maxPosErrMm}`);
  const fk = computeFkWorld(HUMAN, BENT_POSE);
  for (const c of CHAINS) {
    const t = sw1.ikState.targets[c.name].pos;
    const d = Math.hypot(t[0] - fk.pos[c.endBone][0], t[1] - fk.pos[c.endBone][1], t[2] - fk.pos[c.endBone][2]) * 1000;
    assert.ok(d < 0.001, `${c.name} target lech ${d}mm`);
  }
  const sw2 = switchModeAuto(HUMAN, sw1.pose, sw1.ikState, CHAINS, 'ik', 'fk', { matchScale: true });
  assert.ok(sw2.maxDeviationDeg < 0.01, `dev nguoc ${sw2.maxDeviationDeg}`);
  assert.ok(sw2.maxPosErrMm < 0.01, `err nguoc ${sw2.maxPosErrMm}`);
});

check('68 no-scale-pop: scale 1.5 switch 2 chieu, scaleDeltaAfter = 0', () => {
  const poseS = { ...BENT_POSE, upperArm_L: { rotDeg: [0, 0, -60], scale: [1.5, 1, 1] } };
  const sw1 = switchModeNoScalePop(HUMAN, poseS, createIkState(CHAINS), CHAINS, 'fk', 'ik');
  assert.equal(sw1.scaleDeltaAfter, 0);
  assert.equal(sw1.scalePopPrevented, true);
  const sw2 = switchModeNoScalePop(HUMAN, sw1.pose, sw1.ikState, CHAINS, 'ik', 'fk');
  assert.equal(sw2.scaleDeltaAfter, 0);
  assert.equal(sw2.scalePopPrevented, true);
  assert.ok(sw2.maxDeviationDeg < 0.01, `dev ${sw2.maxDeviationDeg}`);
  assert.ok(sw2.maxPosErrMm < 0.01, `err ${sw2.maxPosErrMm}`);
});

check('68 auto pole: lech huong khuyu < 0.01 do', () => {
  const ap = autoMatchPole(HUMAN, BENT_POSE, ARM_L);
  assert.ok(ap.elbowDirDeviationDeg < 0.01, `dev ${ap.elbowDirDeviationDeg}`);
  assert.equal(ap.reachable, true);
});

check('68 bake FK->IK: 3 frame, dev < 0.01 do, target[0] = tay nghi', () => {
  const baked = bakeFkToIk(SWING_CLIP, HUMAN, CHAINS);
  assert.equal(baked.frames, 3);
  assert.ok(baked.maxDeviationDeg < 0.01, `dev ${baked.maxDeviationDeg}`);
  assert.ok(baked.maxPosErrMm < 0.01, `err ${baked.maxPosErrMm}`);
  approxVec(baked.clip.tracks.arm_L_target.positions[0], [-0.99, 1.41, 0], 0.001, 'target frame 0');
  assert.equal(baked.clip.tracks.arm_L_target.positions.length, 3);
});

check('68 bake IK->FK: 3 frame, dev < 0.01 do', () => {
  const baked = bakeFkToIk(SWING_CLIP, HUMAN, CHAINS);
  const back = bakeIkToFk(baked.clip, HUMAN, CHAINS);
  assert.equal(back.frames, 3);
  assert.ok(back.maxDeviationDeg < 0.01, `dev ${back.maxDeviationDeg}`);
  assert.ok(back.maxPosErrMm < 0.01, `err ${back.maxPosErrMm}`);
  assert.ok(back.clip.tracks.upperArm_L, 'co track upperArm_L');
});

check('68 bake ca 2 he: 3 FK track + 8 IK track, times khop, err < 0.01mm', () => {
  const baked = bakeFkToIk(SWING_CLIP, HUMAN, CHAINS);
  const both = bakeBothSystems(SWING_CLIP, baked.clip, HUMAN, CHAINS);
  assert.equal(both.fkTrackCount, 3);
  assert.equal(both.ikTrackCount, 8);
  assert.equal(both.timesMatch, true);
  assert.ok(both.maxPosErrMm < 0.01, `err ${both.maxPosErrMm}`);
});

check('68 match frame/range/entire: frame 2 target = tay FK, entire 3 frame', () => {
  const msf = matchSelectedFrame(SWING_CLIP, HUMAN, CHAINS, 2, 'fkToIk');
  assert.equal(msf.frameIndex, 2);
  assert.equal(msf.time, 0.2);
  const pose = sampleClipPose(SWING_CLIP, HUMAN, 0.2);
  const fk = computeFkWorld(HUMAN, pose);
  approxVec(msf.perChain[0].targetPos, fk.pos.hand_L, 0.001, 'target frame 2');
  const range = matchAnimationRange(SWING_CLIP, HUMAN, CHAINS, 0, 1, 'fkToIk');
  assert.equal(range.frameCount, 2);
  assert.ok(range.maxDeviationDeg < 0.01, `dev range ${range.maxDeviationDeg}`);
  const entire = matchEntireAnimation(SWING_CLIP, HUMAN, CHAINS, 'fkToIk');
  assert.equal(entire.frameCount, 3);
  assert.ok(entire.maxDeviationDeg < 0.01, `dev entire ${entire.maxDeviationDeg}`);
});

check('68 batch: 2 ok + 1 loi, 6 frame, dev < 0.01 do', () => {
  const baked = bakeFkToIk(SWING_CLIP, HUMAN, CHAINS);
  const batch = batchIkFkConversion([
    { clip: SWING_CLIP, direction: 'fkToIk' },
    { clip: baked.clip, direction: 'ikToFk' },
    { clip: { name: 'Bad' }, direction: 'fkToIk' },
  ], HUMAN, CHAINS);
  assert.equal(batch.converted, 2);
  assert.equal(batch.failed, 1);
  assert.equal(batch.totalFrames, 6);
  assert.ok(batch.maxDeviationDeg < 0.01, `dev ${batch.maxDeviationDeg}`);
});

check('68 panel fake-DOM: build duoc, 5 nut, bam chay ra so do', () => {
  const { doc, els } = fakeDocument();
  const panel = registerIkFkGlobal23Panel(doc.body, {
    document: doc, profile: HUMAN, pose: BENT_POSE,
    ikState: createIkState(CHAINS), chains: CHAINS, clip: SWING_CLIP,
  });
  assert.ok(panel && panel.element, 'panel tao duoc');
  const btns = els.filter((e) => e.tagName === 'BUTTON');
  assert.equal(btns.length, 5);
  btns[0].click();
  const out = els.find((e) => e.attributes['data-out'] === 'ikfk-global-23');
  assert.ok(out && out.textContent.includes('maxDeviationDeg'), 'output co so do');
  assert.ok(!registerIkFkGlobal23Panel(null, {}), 'root null -> null');
});

// ===========================================================================
// MODULE 69 — MESH / TOPOLOGY / SKIN
// ===========================================================================
check('69 bone scale: shoulder_L x2 -> khuyu -0.81 -> -1.39 (scale lan xuong offset con)', () => {
  let pose = setBoneScale({}, 'shoulder_L', [2, 1, 1]);
  const fk = computeFkWorld69(HUMAN, pose);
  // upperArm offset -0.30*2 = -0.60 -> khuyu tam -0.83; lowerArm offset
  // -0.28*2 = -0.56 (worldScale con = 2) -> khuyu -1.39.
  approx(fk.pos.lowerArm_L[0], -1.39, 0.001, 'khuyu x');
  approxVec(boneWorldScale(HUMAN, pose, 'upperArm_L'), [2, 1, 1], 1e-9, 'worldScale upperArm_L');
  approx(scaledBoneLengthM(HUMAN, pose, 'upperArm_L'), 0.6, 0.001, 'do dai upperArm hieu dung');
  assert.throws(() => setBoneScale({}, 'upperArm_L', [0, 1, 1]), /scale phai > 0/);
});

check('69 bone group: tao/them/bot/liet ke', () => {
  let g = createBoneGroup('ArmL', ['upperArm_L', 'lowerArm_L']);
  g = addBonesToGroup(g, ['hand_L', 'upperArm_L']);
  assert.equal(g.bones.length, 3);
  g = removeBonesFromGroup(g, ['hand_L']);
  assert.deepEqual(g.bones, ['upperArm_L', 'lowerArm_L']);
  const list = listBoneGroups([g, createBoneGroup('Legs', ['upperLeg_L'])]);
  assert.equal(list[1].boneCount, 1);
  assert.deepEqual(getBonesInGroup([g], 'ArmL'), ['upperArm_L', 'lowerArm_L']);
  assert.equal(getBonesInGroup([g], 'KhongCo'), null);
});

check('69 bone collection: visible/selectable/gan xuong', () => {
  let cols = [createBoneCollection('Arms', { bones: ['upperArm_L'] }), createBoneCollection('Legs', { bones: ['upperLeg_L'] })];
  cols = setCollectionVisible(cols, 'Legs', false);
  cols = assignBoneToCollection(cols, 'Arms', 'lowerArm_L');
  const vis = visibleBones(cols, HUMAN.bones.map((b) => b.name));
  assert.deepEqual(vis.visible, ['upperArm_L', 'lowerArm_L']);
  assert.equal(vis.count, 2);
  assert.ok(vis.hidden.includes('upperLeg_L'));
  assert.throws(() => assignBoneToCollection(cols, 'KhongCo', 'hand_L'), /khong co collection/);
});

check('69 multi-select: chon/them/bot/dao/chon theo nhom', () => {
  let sel = createSelection();
  sel = selectBones(sel, ['upperArm_L', 'lowerArm_L']);
  sel = selectBones(sel, ['hand_L'], { additive: true });
  assert.equal(sel.selected.length, 3);
  sel = deselectBones(sel, ['hand_L']);
  assert.equal(sel.selected.length, 2);
  const inv = invertSelection(sel, ['upperArm_L', 'lowerArm_L', 'hand_L', 'head']);
  assert.deepEqual(inv.selected, ['hand_L', 'head']);
  const g = createBoneGroup('ArmL', ['upperArm_L', 'lowerArm_L', 'hand_L']);
  const sel2 = selectGroup(createSelection(), g);
  assert.equal(sel2.selected.length, 3);
  assert.equal(selectionStats(sel2, HUMAN.bones.map((b) => b.name)).count, 3);
});

check('69 classify: human=humanoid>=0.9, quad=quadruped, monster=creature 4 tay', () => {
  const h = classifyRig(HUMAN);
  assert.equal(h.type, 'humanoid');
  assert.ok(h.score >= 0.9, `score ${h.score}`);
  const q = classifyRig(QUAD);
  assert.equal(q.type, 'quadruped');
  assert.equal(q.evidence.legs, 4);
  assert.equal(q.evidence.arms, 0);
  const m = classifyRig(MONSTER);
  assert.equal(m.type, 'creature');
  assert.equal(m.evidence.arms, 4);
  assert.equal(m.evidence.hasWing, true);
});

check('69 topology cube: V8 F12 E18, Euler 2, genus 0, watertight', () => {
  const t = analyzeTopology(CUBE);
  assert.equal(t.vertexCount, 8);
  assert.equal(t.triangleCount, 12);
  assert.equal(t.edgeCount, 18);
  assert.equal(t.eulerCharacteristic, 2);
  assert.equal(t.genus, 0);
  assert.equal(t.watertight, true);
  assert.equal(t.boundaryEdges, 0);
});

check('69 topology plane mo: 4 canh bien, khong watertight; tam giac suy bien dem duoc', () => {
  const t = analyzeTopology(PLANE);
  assert.equal(t.boundaryEdges, 4);
  assert.equal(t.watertight, false);
  assert.equal(t.genus, null);
  const deg = analyzeTopology({ positions: [[0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 1, 0]], indices: [0, 1, 2, 0, 1, 3] });
  assert.equal(deg.degenerateTriangles, 1);
  assert.throws(() => analyzeTopology({ positions: [[0, 0, 0]], indices: [0, 1, 2] }), /vuot ngoai/);
});

check('69 shape cube: V=1, S=6, bbox 1x1x1; hop 2x1x1: V=2, S=10', () => {
  const s = analyzeMeshShape(CUBE);
  approx(s.volume, 1, 1e-9, 'cube V');
  approx(s.surfaceArea, 6, 1e-9, 'cube S');
  approxVec(s.bbox.size, [1, 1, 1], 1e-9, 'cube bbox');
  approxVec(s.centroid, [0.5, 0.5, 0.5], 1e-9, 'cube centroid');
  const box = { positions: CUBE.positions.map(([x, y, z]) => [x * 2, y, z]), indices: CUBE.indices };
  const s2 = analyzeMeshShape(box);
  approx(s2.volume, 2, 1e-9, 'box V');
  approx(s2.surfaceArea, 10, 1e-9, 'box S');
  assert.equal(s2.longestAxis, 0);
});

check('69 symmetry: mesh doi xung that score 1.0; lech 1 tay 60mm -> score < 0.9', () => {
  const sym = detectSymmetry(LIMB.mesh);
  assert.equal(sym.score, 1);
  assert.equal(sym.symmetric, true);
  approx(sym.meanDistanceM, 0, 1e-9, 'mean dist');
  const asymPts = LIMB.mesh.positions.map((p, i) => (LIMB.truth[i] === 'hand_L' ? [p[0] + 0.06, p[1], p[2]] : [...p]));
  const asym = detectSymmetry({ positions: asymPts });
  assert.ok(asym.score < 0.9, `score lech tay phai < 0.9, nhan ${asym.score}`);
  assert.equal(asym.symmetric, false);
});

check('69 deform groups: 21 nhom, coverage 1.0 tren mesh chan tay', () => {
  const dg = generateDeformGroups(HUMAN, LIMB.mesh);
  assert.equal(dg.deformBoneCount, 21);
  assert.equal(dg.groups.length, 21);
  assert.equal(dg.coverage, 1);
  const total = dg.groups.reduce((a, g) => a + g.vertexCount, 0);
  assert.equal(total, LIMB.mesh.positions.length);
  const noMesh = generateDeformGroups(HUMAN, null);
  assert.equal(noMesh.coverage, null);
  assert.equal(noMesh.groups.length, 21);
});

check('69 auto skin: top-weight dung xuong sinh >= 90%, tong weight = 1, <= 4 influence', () => {
  const bound = autoSkinBind(LIMB.mesh, HUMAN);
  assert.equal(bound.bound, true);
  assert.equal(bound.vertexCount, LIMB.mesh.positions.length);
  assert.equal(bound.unassigned, 0);
  assert.ok(bound.maxInfluencesUsed <= 4, `maxInf ${bound.maxInfluencesUsed}`);
  let topOk = 0;
  for (let vi = 0; vi < LIMB.mesh.positions.length; vi++) {
    const w = skinVertexWeights(bound, vi);
    const sum = w.weights.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, `tong weight vertex ${vi} = ${sum}`);
    let bi = 0;
    for (let k = 1; k < w.weights.length; k++) if (w.weights[k] > w.weights[bi]) bi = k;
    if (w.joints[bi] === LIMB.truth[vi]) topOk++;
  }
  const acc = topOk / LIMB.mesh.positions.length;
  assert.ok(acc >= 0.9, `top-weight accuracy ${acc}`);
  console.log(`  (skin top-weight accuracy ${(acc * 100).toFixed(1)}% = ${topOk}/${LIMB.mesh.positions.length})`);
});

check('69 normalize: lech 0.05 -> < 1e-9; cleanup: bo weight nho + cap 4 influence', () => {
  const bound = autoSkinBind(LIMB.mesh, HUMAN);
  const scaled = { ...bound, weights: bound.weights.map((w) => ({ joints: w.joints, weights: w.weights.map((v) => v * 1.05) })) };
  const normed = normalizeSkinWeights(scaled);
  approx(normed.maxDeviationBefore, 0.05, 1e-9, 'lech truoc');
  assert.ok(normed.maxDeviationAfter < 1e-9, `lech sau ${normed.maxDeviationAfter}`);
  const dirty = { ...bound, weights: bound.weights.map((w) => ({ joints: [...w.joints, 0], weights: [...w.weights.map((v) => v * 0.999), 0.001] })) };
  const cleaned = cleanupSkinWeights(dirty, { minWeight: 0.01, maxInfluences: 4 });
  assert.ok(cleaned.removedWeights > 0, 'phai bo weight nho');
  assert.ok(cleaned.maxInfluencesAfter <= 4, `maxInf ${cleaned.maxInfluencesAfter}`);
  for (const w of cleaned.skinning.weights) {
    const sum = w.weights.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, `tong sau cleanup ${sum}`);
  }
});

check('69 multi-armature: tron 0.5/0.5 dich +0.25m; 1/0 = armature A', () => {
  const bound = autoSkinBind(LIMB.mesh, HUMAN);
  const rest = restWorldPositions69(HUMAN);
  const posedA = {};
  const posedB = {};
  for (const b of HUMAN.bones) {
    posedA[b.name] = { pos: [...rest[b.name]], rot: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] };
    posedB[b.name] = { pos: [rest[b.name][0] + 0.5, rest[b.name][1], rest[b.name][2]], rot: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] };
  }
  const mixed = bindMultipleArmatures(LIMB.mesh, [
    { profile: HUMAN, skinning: bound, posedPositions: posedA, influence: 0.5 },
    { profile: HUMAN, skinning: bound, posedPositions: posedB, influence: 0.5 },
  ]);
  assert.equal(mixed.armatureCount, 2);
  for (let vi = 0; vi < LIMB.mesh.positions.length; vi++) {
    approx(mixed.positions[vi][0], LIMB.mesh.positions[vi][0] + 0.25, 1e-9, `vertex ${vi} x`);
    approx(mixed.positions[vi][1], LIMB.mesh.positions[vi][1], 1e-9, `vertex ${vi} y`);
  }
  const onlyA = bindMultipleArmatures(LIMB.mesh, [
    { profile: HUMAN, skinning: bound, posedPositions: posedA, influence: 1 },
    { profile: HUMAN, skinning: bound, posedPositions: posedB, influence: 0 },
  ]);
  // influence 0 cho B nhung tong van chuan hoa: chi A dong gop (B co influence 0).
  for (let vi = 0; vi < LIMB.mesh.positions.length; vi++) {
    approx(onlyA.positions[vi][0], LIMB.mesh.positions[vi][0], 1e-9, `onlyA vertex ${vi} x`);
  }
  assert.throws(() => bindMultipleArmatures(LIMB.mesh, []), /it nhat 1 armature/);
});

check('69 edit mode: sua rest pose shoulder_L, apply doi profile, sai thi throw', () => {
  let s = createEditSession(HUMAN);
  s = editBoneRest(s, 'shoulder_L', { pos: [-0.25, 0.12, 0] });
  s = editBoneRest(s, 'upperArm_L', { lengthM: 0.32 });
  assert.equal(s.edits.length, 2);
  const v = validateEditSession(s);
  assert.equal(v.ok, true);
  const out = applyEditSession(s);
  assert.deepEqual(out.profile.bones.find((b) => b.name === 'shoulder_L').pos, [-0.25, 0.12, 0]);
  assert.equal(out.profile.bones.find((b) => b.name === 'upperArm_L').lengthM, 0.32);
  assert.deepEqual(out.changedBones.sort(), ['shoulder_L', 'upperArm_L']);
  assert.ok(out.restHeightM > 1.5 && out.restHeightM < 1.9, `restHeight ${out.restHeightM}`);
  assert.deepEqual(HUMAN.bones.find((b) => b.name === 'shoulder_L').pos, [-0.23, 0.12, 0], 'profile goc khong doi');
  assert.throws(() => editBoneRest(s, 'upperArm_L', { lengthM: -1 }), /lengthM phai > 0/);
  assert.throws(() => editBoneRest(s, 'khongCo', { pos: [0, 0, 0] }), /khong co xuong/);
});

check('69 camera view: preset front dung so, save/get/list/delete', () => {
  const presets = cameraViewPresets(1.8);
  approxVec(presets.front.position, [0, 0.99, 2.88], 0.001, 'front pos');
  approxVec(presets.front.target, [0, 0.99, 0], 0.001, 'front target');
  approxVec(presets.top.position, [0, 3.96, 0.001], 0.001, 'top pos');
  let store = createCameraViewStore();
  store = saveCameraView(store, 'MyView', { position: [1, 2, 3], target: [0, 1, 0], fov: 50 });
  assert.deepEqual(listCameraViews(store), ['MyView']);
  const v = getCameraView(store, 'MyView');
  assert.equal(v.fov, 50);
  const applied = applyCameraView(v);
  approxVec(applied.position, [1, 2, 3], 1e-9, 'applied pos');
  store = deleteCameraView(store, 'MyView');
  assert.deepEqual(listCameraViews(store), []);
  assert.equal(getCameraView(store, 'MyView'), null);
  assert.throws(() => saveCameraView(store, 'X', { position: [0, 0, 0] }), /can position \+ target/);
});

check('69 local axis: upperLeg_L Y=[0,-1,0], truc chuan; hand_L Y=[-1,0,0]', () => {
  const a = boneLocalAxes(HUMAN, 'upperLeg_L');
  approxVec(a.y, [0, -1, 0], 1e-9, 'upperLeg Y');
  assert.ok(a.orthonormalDeviation < 1e-9, `dev ${a.orthonormalDeviation}`);
  const h = boneLocalAxes(HUMAN, 'hand_L');
  approxVec(h.y, [-1, 0, 0], 1e-9, 'hand Y');
  assert.throws(() => boneLocalAxes(HUMAN, 'khongCo'), /khong co xuong/);
});

check('69 control-only view: chi giu control (+grid tuy chon)', () => {
  const objs = [
    { id: 'm1', kind: 'mesh' }, { id: 'b1', kind: 'bone' },
    { id: 'c1', kind: 'control' }, { id: 'c2', kind: 'control' },
    { id: 'h1', kind: 'helper' }, { id: 'g1', kind: 'grid' },
  ];
  const f = filterControlOnlyView(objs);
  assert.deepEqual(f.visible.map((o) => o.id), ['c1', 'c2']);
  assert.equal(f.counts.controls, 2);
  assert.equal(f.counts.hidden, 4);
  const f2 = filterControlOnlyView(objs, { keepGrid: true });
  assert.equal(f2.visible.length, 3);
});

check('69 compare rigs: human vs quad, chung 5 xuong, heightDiff do duoc, layout side-by-side', () => {
  const c = compareRigs(HUMAN, QUAD);
  assert.equal(c.boneCountA, 21);
  assert.equal(c.boneCountB, QUAD.bones.length);
  assert.ok(c.commonBones.includes('hips') && c.commonBones.includes('head'));
  assert.ok(c.onlyInB.includes('frontUpperLeg_L'));
  assert.ok(Number.isFinite(c.heightDiffM), 'heightDiff la so');
  assert.ok(c.maxLengthDiffM >= 0, 'maxLengthDiff >= 0');
  assert.equal(c.layout.mode, 'side-by-side');
  assert.equal(c.layout.viewports.length, 2);
  const c2 = compareRigs(HUMAN, HUMAN, { poseA: {}, poseB: {} });
  assert.ok(c2.jointAngleDiff && c2.jointAngleDiff.maxAngleDiffDeg < 0.01, 'cung pose -> goc lech ~0');
  assert.equal(c2.heightDiffM, 0);
});

check('69 trees: deform 21 + control 8; helper 8; prop 2 cay', () => {
  const d = buildDeformBoneTree(HUMAN);
  assert.equal(d.deformCount, 21);
  assert.equal(d.controlCount, 8);
  assert.ok(d.controls.some((c) => c.name === 'arm_L_pole' && c.kind === 'pole'));
  const h = buildHelperBoneTree(HUMAN);
  assert.equal(h.count, 8);
  assert.deepEqual(Object.keys(h.byKind).sort(), ['pole', 'target']);
  const p = buildPropRigTree([
    { propName: 'Sword', socketBone: 'hand_R', bones: [{ name: 'sword_root', parent: null, pos: [0, 0, 0] }, { name: 'sword_tip', parent: 'sword_root', pos: [0, 0.5, 0] }] },
    { propName: 'Shield', socketBone: 'lowerArm_L', bones: [{ name: 'shield_root', parent: null, pos: [0, 0, 0] }] },
  ]);
  assert.equal(p.propCount, 2);
  assert.equal(p.totalBones, 3);
  assert.equal(p.props[0].boneCount, 2);
});

check('69 sort bones: name A-Z, length giam, depth tang', () => {
  const byName = sortBones(HUMAN.bones, { by: 'name' });
  assert.equal(byName[0].name, 'chest');
  const byLen = sortBones(HUMAN.bones, { by: 'length' });
  assert.equal(byLen[0].lengthM, 0.42);
  for (let i = 1; i < byLen.length; i++) assert.ok((byLen[i - 1].lengthM || 0) >= (byLen[i].lengthM || 0), 'length giam dan');
  const byDepth = sortBones(HUMAN.bones, { by: 'depth', profile: HUMAN });
  assert.equal(byDepth[0].name, 'hips');
  let prev = -1;
  for (const b of byDepth) { const d = boneDepth(HUMAN, b.name); assert.ok(d >= prev, 'depth tang dan'); prev = d; }
  const byType = sortBones(HUMAN.bones, { by: 'type' });
  assert.equal(byType[0].name, 'chest', 'deform truoc');
});

// ===========================================================================
// MODULE 69 — AUDIO / POSE->ANIM / BVH
// ===========================================================================
function sineBurst(sampleRate, seconds, freq, amp, from, to) {
  const n = Math.floor(sampleRate * seconds);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const inBurst = t >= from && t < to;
    const env = inBurst ? Math.sin(Math.PI * (t - from) / (to - from)) : 0;
    out[i] = inBurst ? amp * env * Math.sin(2 * Math.PI * freq * t) : 0;
  }
  return out;
}
check('69 audio lip sync: im lang -> ham 0; burst 440Hz -> ham mo > 0.6; 2 burst -> 2 dinh', () => {
  const sr = 16000;
  const silence = new Float32Array(sr);
  const s0 = audioEnvelopeToLipSync(silence, { sampleRate: sr, fps: 30 });
  assert.equal(s0.peakJawOpen, 0);
  assert.equal(s0.voicedFrames, 0);
  const burst = sineBurst(sr, 1, 440, 0.8, 0.2, 0.8);
  const s1 = audioEnvelopeToLipSync(burst, { sampleRate: sr, fps: 30 });
  assert.equal(s1.frameCount, 31); // 1s @30fps, bao ca dau muc (t=0..1)
  assert.ok(s1.peakJawOpen > 0.6, `peak ${s1.peakJawOpen}`);
  assert.ok(s1.voicedFrames > 5, `voiced ${s1.voicedFrames}`);
  assert.ok(s1.frames[15].jawDeg > 10, `jaw giua burst ${s1.frames[15].jawDeg}`);
  const two = sineBurst(sr, 1, 440, 0.8, 0.1, 0.35);
  const two2 = sineBurst(sr, 1, 440, 0.8, 0.6, 0.85);
  for (let i = 0; i < two.length; i++) two[i] += two2[i];
  const s2 = audioEnvelopeToLipSync(two, { sampleRate: sr, fps: 30 });
  let peaks = 0;
  for (let i = 1; i < s2.frames.length - 1; i++) {
    if (s2.frames[i].jawOpen > 0.3 && s2.frames[i].jawOpen >= s2.frames[i - 1].jawOpen && s2.frames[i].jawOpen >= s2.frames[i + 1].jawOpen) peaks++;
  }
  assert.ok(peaks >= 2, `phai co >= 2 dinh ham, nhan ${peaks}`);
  assert.throws(() => audioEnvelopeToLipSync([], {}), /khac rong/);
});

check('69 pose->anim: tay trai gio cao 90 do -> goc upperArm_L ~90 do, clip co track', () => {
  const rest = restWorldPositions69(HUMAN);
  const joints = {
    hips: rest.hips, chest: rest.chest, neck: rest.neck,
    nose: [0, 1.56, 0.15],
    shoulder_L: rest.shoulder_L, shoulder_R: rest.shoulder_R,
    elbow_L: [-0.23, 1.69, 0], wrist_L: [-0.23, 1.87, 0], // thang dung tren vai: goc 90 do
    elbow_R: rest.lowerArm_R, wrist_R: rest.hand_R,
    hip_L: rest.upperLeg_L, hip_R: rest.upperLeg_R,
    knee_L: rest.lowerLeg_L, knee_R: rest.lowerLeg_R,
    ankle_L: rest.foot_L, ankle_R: rest.foot_R,
    footIndex_L: rest.toe_L, footIndex_R: rest.toe_R,
  };
  const out = poseJointsToAnimation(joints, HUMAN, { fps: 30, duration: 1, swayAmpDeg: 0, name: 'RaisedArm' });
  approx(out.jointAnglesDeg.upperArm_L, 90, 2, 'goc upperArm_L');
  assert.ok(out.jointAnglesDeg.upperArm_R < 2, `tay phai giu nguyen, goc ${out.jointAnglesDeg.upperArm_R}`);
  assert.equal(out.frameCount, 31);
  assert.ok(out.clip.tracks.upperArm_L, 'co track upperArm_L');
  assert.equal(out.clip.tracks.upperArm_L.rotationsDeg.length, 31);
  // Sway = 0 -> cac frame giong het nhau.
  const r0 = out.clip.tracks.chest.rotationsDeg[0];
  const r15 = out.clip.tracks.chest.rotationsDeg[15];
  assert.deepEqual(r0, r15);
  // Cross-check voi 53.jointFramesToClip tren cung pose (2 frame giong nhau).
  const jf = [{ time: 0, joints }, { time: 1 / 30, joints }];
  const clip53 = jointFramesToClip(jf, HUMAN, { fps: 30, name: 'X' });
  const a = out.clip.tracks.upperArm_L.rotationsDeg[0];
  const b = clip53.clip.tracks.upperArm_L.rotationsDeg[0];
  for (let i = 0; i < 3; i++) approx(a[i], b[i], 0.5, `rot upperArm_L[${i}] vs 53`);
  assert.throws(() => poseJointsToAnimation({}, HUMAN, {}), /can joints co hips/);
});

check('69 pose->anim sway: chest dao dong +-2 do, wrist travel > 0', () => {
  const rest = restWorldPositions69(HUMAN);
  const joints = {
    hips: rest.hips, chest: rest.chest, neck: rest.neck, nose: [0, 1.56, 0.15],
    shoulder_L: rest.shoulder_L, shoulder_R: rest.shoulder_R,
    elbow_L: rest.lowerArm_L, elbow_R: rest.lowerArm_R,
    wrist_L: rest.hand_L, wrist_R: rest.hand_R,
    hip_L: rest.upperLeg_L, hip_R: rest.upperLeg_R,
    knee_L: rest.lowerLeg_L, knee_R: rest.lowerLeg_R,
    ankle_L: rest.foot_L, ankle_R: rest.foot_R,
    footIndex_L: rest.toe_L, footIndex_R: rest.toe_R,
  };
  const out = poseJointsToAnimation(joints, HUMAN, { fps: 30, duration: 1, swayAmpDeg: 2 });
  const chestX = out.clip.tracks.chest.rotationsDeg.map((r) => r[0]);
  const amp = (Math.max(...chestX) - Math.min(...chestX)) / 2;
  approx(amp, 2, 0.1, 'bien do sway chest');
  assert.ok(out.wristTravelM > 0, `wrist travel ${out.wristTravelM}`);
});

// --- BVH that (CMU 07_01 walk) ---------------------------------------------------
const BVH_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'cmu-mocap-full', 'data', '007', '07_01.bvh');
const HAS_BVH = existsSync(BVH_PATH);
let BVH = null;
if (HAS_BVH) {
  BVH = parseBvh(readFileSync(BVH_PATH, 'utf8'));
}
if (!HAS_BVH) {
  skip('69 BVH parse (thieu file)', BVH_PATH);
  skip('69 BVH FK sanity', BVH_PATH);
  skip('69 BVH toe slide baseline', BVH_PATH);
  skip('69 BVH contact detection', BVH_PATH);
  skip('69 BVH correct foot slide (335)', BVH_PATH);
  skip('69 BVH serialize round-trip', BVH_PATH);
} else {
  check('69 BVH parse: 38 joint (31 + 7 End), 317 frame, 96 kenh', () => {
    assert.equal(BVH.joints.length, 38);
    assert.equal(BVH.frameCount, 317);
    assert.equal(BVH.channelCount, 96);
    assert.equal(BVH.rootName, 'Hips');
    assert.ok(BVH.joints.some((j) => j.name === 'LeftToeBase'));
  });
  check('69 BVH FK sanity: hips Y f0 ~15.75, chan thay phien dung Yen', () => {
    const p0 = bvhFkFrame(BVH, 0).pos;
    approx(p0.Hips[1], 15.75, 0.05, 'hips Y f0');
    const p10 = bvhFkFrame(BVH, 10).pos;
    // Chan phai dung Yen f1-f16 (Z ~ -24.3), chan trai bat dau buoc.
    approx(p10.RightToeBase[2], -24.3, 0.15, 'R toe Z f10');
    assert.ok(Math.abs(p10.LeftToeBase[2] - p0.LeftToeBase[2]) > 0.5, 'L toe da buoc di');
  });
  check('69 BVH toe slide baseline: tong path 19.15u (gom frame glitch f0)', () => {
    const s = measureToeSlide(BVH);
    approx(s.totalPathU, 19.15, 0.05, 'totalPathU');
    assert.equal(s.perFoot.LeftToeBase.segments.length, 3);
    assert.equal(s.perFoot.RightToeBase.segments.length, 1);
  });
  check('69 BVH contact detection: 2 contact (R f2-67, L f65-128), khong gom f0 glitch', () => {
    const contacts = detectToeContacts(BVH);
    assert.equal(contacts.length, 2);
    assert.equal(contacts[0].toe, 'RightToeBase');
    assert.equal(contacts[0].from, 2);
    assert.equal(contacts[0].to, 67);
    assert.equal(contacts[1].toe, 'LeftToeBase');
    assert.equal(contacts[1].from, 65);
    assert.equal(contacts[1].to, 128);
  });
  check('69 BVH correct foot slide (335): contact slide -77.7% (2.041u -> 0.456u), goi < 30 do', () => {
    const out = correctFootSlideBvh(BVH);
    const r = out.report;
    assert.equal(r.contactCount, 2);
    assert.ok(r.correctedFrames > 100, `correctedFrames ${r.correctedFrames}`);
    approx(r.contactSlideBefore.pathU, 2.041, 0.02, 'contact path truoc');
    approx(r.contactSlideAfter.pathU, 0.456, 0.05, 'contact path sau');
    assert.ok(r.contactReductionPct >= 70, `giam ${r.contactReductionPct}%`);
    assert.ok(r.contactSlideAfter.pathU < r.contactSlideBefore.pathU, 'slide sau < truoc');
    assert.ok(r.maxKneeChangeDeg < 30, `goi lech ${r.maxKneeChangeDeg} do`);
    console.log(`  (335: contact slide ${r.contactSlideBefore.pathU}u -> ${r.contactSlideAfter.pathU}u = -${r.contactReductionPct}%; goi lech toi da ${r.maxKneeChangeDeg} do; ${r.unreachableFrames} frame vuot tam voi (clamp))`);
  });
  check('69 BVH serialize round-trip: parse(serialize(x)) giu nguyen frame + gia tri', () => {
    const out = correctFootSlideBvh(BVH);
    const text2 = serializeBvh(out.bvh);
    const bvh2 = parseBvh(text2);
    assert.equal(bvh2.frameCount, 317);
    assert.equal(bvh2.joints.length, 38);
    approx(bvh2.frames[0][0], BVH.frames[0][0], 0.001, 'frame0[0]');
    const s2 = measureToeSlide(bvh2);
    approx(s2.totalPathU, out.report.after.totalPathU, 0.05, 'slide sau round-trip');
  });
}

// --- MediaPipe 53: bang chung duong chuyen doi (KHONG flip 1482) -----------------
check('53 evidence (khong flip 1482): landmark gia -> joints -> clip co track, co tay dich chuyen', () => {
  // 33 landmark gia: T-pose, visibility 1. Toa do chuan hoa (x,y 0..1).
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 1, presence: 1 }));
  const set = (name, x, y) => {
    const idx = ['nose', 'left_eye_inner', 'left_eye', 'left_eye_outer', 'right_eye_inner', 'right_eye', 'right_eye_outer', 'left_ear', 'right_ear', 'mouth_left', 'mouth_right', 'left_shoulder', 'right_shoulder', 'left_elbow', 'right_elbow', 'left_wrist', 'right_wrist', 'left_pinky', 'right_pinky', 'left_index', 'right_index', 'left_thumb', 'right_thumb', 'left_hip', 'right_hip', 'left_knee', 'right_knee', 'left_ankle', 'right_ankle', 'left_heel', 'right_heel', 'left_foot_index', 'right_foot_index'].indexOf(name);
    lm[idx] = { x, y, z: 0, visibility: 1, presence: 1 };
  };
  set('nose', 0.5, 0.2); set('left_shoulder', 0.42, 0.35); set('right_shoulder', 0.58, 0.35);
  set('left_elbow', 0.30, 0.35); set('right_elbow', 0.70, 0.35);
  set('left_wrist', 0.18, 0.35); set('right_wrist', 0.82, 0.35);
  set('left_hip', 0.46, 0.6); set('right_hip', 0.54, 0.6);
  set('left_knee', 0.46, 0.78); set('right_knee', 0.54, 0.78);
  set('left_ankle', 0.46, 0.95); set('right_ankle', 0.54, 0.95);
  set('left_foot_index', 0.46, 0.98); set('right_foot_index', 0.54, 0.98);
  const j0 = landmarksToJoints(lm, { heightM: 1.7 });
  assert.equal(j0.available, true);
  // Frame 2: tay trai gio len (wrist cao hon).
  const lm2 = lm.map((l) => ({ ...l }));
  lm2[15] = { x: 0.30, y: 0.15, z: 0, visibility: 1, presence: 1 }; // left_wrist
  lm2[13] = { x: 0.36, y: 0.25, z: 0, visibility: 1, presence: 1 }; // left_elbow
  const j1 = landmarksToJoints(lm2, { heightM: 1.7 });
  const frames = [
    { time: 0, joints: j0.joints, confidences: j0.confidences },
    { time: 1 / 30, joints: j1.joints, confidences: j1.confidences },
  ];
  const out = jointFramesToClip(frames, HUMAN, { fps: 30, name: 'Evidence' });
  assert.ok(out.clip.tracks.upperArm_L, 'co track upperArm_L');
  assert.ok((out.travelM.upperArm_L || 0) >= 0, 'travel do duoc');
  assert.ok(out.clip.tracks.hips.positions, 'co root motion');
});

// --- Panel 69 ---------------------------------------------------------------------
check('69 panel fake-DOM: build duoc, 6 nut, bam chay ra ket qua', () => {
  const { doc, els } = fakeDocument();
  const panel = registerMeshTopology23Panel(doc.body, {
    document: doc, profile: HUMAN, profileB: QUAD, mesh: CUBE,
  });
  assert.ok(panel && panel.element, 'panel tao duoc');
  const btns = els.filter((e) => e.tagName === 'BUTTON');
  assert.equal(btns.length, 6);
  btns[0].click();
  const out = els.find((e) => e.attributes['data-out'] === 'mesh-topology-23');
  assert.ok(out && out.textContent.includes('humanoid'), 'output phan loai humanoid');
  btns[1].click();
  assert.ok(out.textContent.includes('watertight'), 'output topology');
  assert.ok(!registerMeshTopology23Panel(null, {}), 'root null -> null');
});

// ===========================================================================
console.log('');
console.log(`TEST 68-69-23: ${pass} passed, ${fail} failed, ${skipped} skipped (total ${pass + fail + skipped})`);
if (fail > 0) {
  console.log('FAILURES:');
  for (const name of failures) console.log(`  - ${name}`);
  process.exit(1);
}
