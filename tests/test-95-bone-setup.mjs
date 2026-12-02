// tests/test-95-bone-setup.mjs — RIGA 2.4 BONE SETUP WINDOW (module 95)
// Node-only, khong browser, khong three. Chay: node tests/test-95-bone-setup.mjs
// Exit 1 khi co FAIL. Do that: tao deform/aux dung so xuong + ten khong
// trung, head/tail dat dung toa do, length/roll doi dung so, parent
// khong tao vong lap (co tinh dat vong lap phai fail dung), connected
// khoang cach = 0, deform toggle dung so luong (+ weight unknown / co
// weight), huong xuong lech dung so + sua ve 0, doi xung do dung,
// hierarchy bat du 5 loai loi tren skeleton co tinh lam loi + sua tu
// dong dung, runAll chay het 12 buoc + dung o buoc loi.
import assert from 'node:assert/strict';

import {
  BONE_SETUP_STEPS, AUX_PATTERNS,
  isDeformBone, countDeformBones, boneHeadPos, boneTailPos, boneLengthMm,
  selectBone, listBones, boneTree,
  createDeformBones, createAuxiliaryBones,
  setBoneHeadStep, setBoneTailStep, adjustBoneLengthStep, adjustBoneRollStep,
  findParentCycle, setBoneParentStep,
  connectedGapMm, setBoneConnectedStep,
  sumWeightsPerBone, setBoneDeformStep,
  checkBoneDirections, fixBoneDirections,
  checkMirrorSymmetry, fixMirrorSymmetry,
  HIERARCHY_ERROR_TYPES, checkHierarchy, fixHierarchy,
  runAllBoneSetupSteps,
} from '../js/riga2/95-bone-setup.js';

let pass = 0, fail = 0;
const failures = [];
function check(name, fn) {
  try { fn(); pass++; console.log(`PASS ${name}`); }
  catch (e) { fail++; failures.push(name); console.log(`FAIL ${name} — ${e.message}`); }
}
const approx = (a, b, tol, label) => {
  assert.ok(Math.abs(a - b) <= tol, `${label}: ${a} != ${b} (tol ${tol})`);
};
const approxVec = (a, b, tol, label) => {
  assert.equal(a.length, 3);
  for (let i = 0; i < 3; i++) approx(a[i], b[i], tol, `${label}[${i}]`);
};
const namesOf = (skel) => skel.bones.map((b) => b.name);

// Fixture sach: doi xung L/R, root hips, tay chan noi nhau dung tail.
function cleanSkeleton() {
  return { bones: [
    { name: 'hips', parent: null, pos: [0, 1.0, 0], rollDeg: 0, lengthM: 0.15, role: 'bone' },
    { name: 'spine', parent: 'hips', pos: [0, 1.15, 0], rollDeg: 0, lengthM: 0.3, role: 'bone' },
    { name: 'upperArm_L', parent: 'spine', pos: [-0.2, 1.4, 0], rollDeg: 10, lengthM: 0.28, role: 'deform', deform: true },
    { name: 'lowerArm_L', parent: 'upperArm_L', pos: [-0.48, 1.4, 0], rollDeg: 0, lengthM: 0.26, role: 'deform', deform: true },
    { name: 'hand_L', parent: 'lowerArm_L', pos: [-0.74, 1.4, 0], rollDeg: 0, lengthM: 0.08, role: 'deform', deform: true },
    { name: 'upperArm_R', parent: 'spine', pos: [0.2, 1.4, 0], rollDeg: 10, lengthM: 0.28, role: 'deform', deform: true },
    { name: 'lowerArm_R', parent: 'upperArm_R', pos: [0.48, 1.4, 0], rollDeg: 0, lengthM: 0.26, role: 'deform', deform: true },
    { name: 'hand_R', parent: 'lowerArm_R', pos: [0.74, 1.4, 0], rollDeg: 0, lengthM: 0.08, role: 'deform', deform: true },
    { name: 'upperLeg_L', parent: 'hips', pos: [-0.1, 1.0, 0], rollDeg: 0, lengthM: 0.45, role: 'deform', deform: true },
    { name: 'upperLeg_R', parent: 'hips', pos: [0.1, 1.0, 0], rollDeg: 0, lengthM: 0.45, role: 'deform', deform: true },
    { name: 'tail', parent: 'hips', pos: [0, 1.0, -0.2], rollDeg: 0, lengthM: 0.3, role: 'bone' },
  ] };
}

// Skeleton co tinh lam loi du 5 loai buoc 12.
function brokenSkeleton() {
  return { bones: [
    { name: 'root', parent: null, pos: [0, 1, 0], rollDeg: 0, lengthM: 0.15, role: 'bone' },
    { name: 'a', parent: 'root', pos: [0, 1.2, 0], rollDeg: 0, lengthM: 0.2, role: 'bone' },
    { name: 'b', parent: 'a', pos: [0, 1.4, 0], rollDeg: 0, lengthM: 0, role: 'bone' }, // zeroLength
    { name: 'c', parent: 'b', pos: [0, 1.4, 0], rollDeg: 0, lengthM: 0.1, role: 'bone' },
    { name: 'd', parent: 'ghost', pos: [0, 1.5, 0], rollDeg: 0, lengthM: 0.1, role: 'bone' }, // missingParent + orphan
    { name: 'e', parent: null, pos: [0.5, 1, 0], rollDeg: 0, lengthM: 0.1, role: 'bone' }, // orphan (root phu)
    { name: 'a', parent: 'root', pos: [0.1, 1.2, 0], rollDeg: 0, lengthM: 0.2, role: 'bone' }, // duplicate
    { name: 'x', parent: 'y', pos: [0, 1.6, 0], rollDeg: 0, lengthM: 0.1, role: 'bone' }, // cycle x<->y
    { name: 'y', parent: 'x', pos: [0, 1.7, 0], rollDeg: 0, lengthM: 0.1, role: 'bone' }, // cycle + orphan
  ] };
}

// --- Meta: 12 buoc + mau aux -------------------------------------------------
check('meta: BONE_SETUP_STEPS du 12 buoc dung thu tu', () => {
  assert.equal(BONE_SETUP_STEPS.length, 12);
  assert.deepEqual(BONE_SETUP_STEPS.map((s) => s.id), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual(Object.keys(AUX_PATTERNS).sort(), ['end', 'helper', 'twist']);
});

// --- Chon xuong ---------------------------------------------------------------
check('chon xuong: selectBone theo ten/id/khong thay', () => {
  const skel = cleanSkeleton();
  skel.bones[0].id = 'bone-001';
  const byName = selectBone(skel, 'spine');
  assert.equal(byName.found, true);
  assert.equal(byName.bone.name, 'spine');
  const byId = selectBone(skel, 'bone-001');
  assert.equal(byId.found, true);
  assert.equal(byId.bone.name, 'hips');
  const missing = selectBone(skel, 'khong-co');
  assert.equal(missing.found, false);
  assert.equal(missing.bone, null);
  assert.match(missing.reason, /không có xương/);
  assert.throws(() => selectBone(skel, ''), /không rỗng/);
});
check('chon xuong: listBones loc role/deform + boneTree co root hips', () => {
  const skel = cleanSkeleton();
  assert.equal(listBones(skel, { role: 'deform' }).length, 8);
  assert.equal(listBones(skel, { deform: true }).length, 8);
  assert.equal(listBones(skel, { parent: 'spine' }).length, 2); // upperArm_L/R
  const tree = boneTree(skel);
  assert.equal(tree.name, 'hips');
  assert.equal(tree.children.length, 4); // spine, upperLeg_L, upperLeg_R, tail
});

// --- Buoc 1: Deform -----------------------------------------------------------
check('buoc 1: tao deform dung so xuong + ten _DEF, khong trung', () => {
  const skel = cleanSkeleton();
  const before = countDeformBones(skel);
  assert.equal(before, 8);
  const r = createDeformBones(skel, ['spine', 'tail']);
  assert.equal(r.status, 'pass');
  assert.deepEqual(r.after.created, ['spine_DEF', 'tail_DEF']);
  assert.equal(r.after.deformCount, 10);
  assert.equal(r.skeleton.bones.length, 13);
  const def = r.skeleton.bones.find((b) => b.name === 'spine_DEF');
  assert.equal(def.role, 'deform');
  approxVec(def.pos, [0, 1.15, 0], 1e-9, 'spine_DEF head = head control');
  assert.equal(def.lengthM, 0.3);
  assert.equal(def.parent, 'hips');
  // Input khong bi doi.
  assert.equal(skel.bones.length, 11);
});
check('buoc 1: chay 2 lan thi ten dedupe _DEF2, rong thi skipped, sai ten thi fail', () => {
  const r1 = createDeformBones(cleanSkeleton(), ['spine']);
  const r2 = createDeformBones(r1.skeleton, ['spine']);
  assert.deepEqual(r2.after.created, ['spine_DEF2']);
  assert.equal(r2.status, 'pass');
  const skipped = createDeformBones(cleanSkeleton(), []);
  assert.equal(skipped.status, 'skipped');
  const bad = createDeformBones(cleanSkeleton(), ['khong-co']);
  assert.equal(bad.status, 'fail');
  assert.match(bad.errors[0], /không tạo được/);
});

// --- Buoc 2: Auxiliary --------------------------------------------------------
check('buoc 2: twist 2 xuong nam doc xuong nguon, dai = 1/2', () => {
  const r = createAuxiliaryBones(cleanSkeleton(), 'upperArm_L', 'twist', { count: 2 });
  assert.equal(r.status, 'pass');
  assert.deepEqual(r.after.created, ['upperArm_L_twist_1', 'upperArm_L_twist_2']);
  const t1 = r.skeleton.bones.find((b) => b.name === 'upperArm_L_twist_1');
  const t2 = r.skeleton.bones.find((b) => b.name === 'upperArm_L_twist_2');
  approxVec(t1.pos, [-0.2, 1.4, 0], 1e-6, 'twist_1 head = head nguon');
  approxVec(t2.pos, [-0.34, 1.4, 0], 1e-6, 'twist_2 head = giua xuong nguon');
  approx(t1.lengthM, 0.14, 1e-9, 'twist length = 0.28/2');
  assert.equal(t2.parent, 'upperArm_L_twist_1');
  assert.equal(t1.role, 'helper');
});
check('buoc 2: helper o giua xuong nguon, end o tail xuong nguon', () => {
  const h = createAuxiliaryBones(cleanSkeleton(), 'upperArm_L', 'helper');
  assert.equal(h.status, 'pass');
  assert.deepEqual(h.after.created, ['upperArm_L_helper']);
  const hb = h.skeleton.bones.find((b) => b.name === 'upperArm_L_helper');
  approxVec(hb.pos, [-0.34, 1.4, 0], 1e-6, 'helper head = giua xuong');
  approx(hb.lengthM, 0.14, 1e-9, 'helper length = 1/2 nguon');
  assert.equal(hb.parent, 'upperArm_L');
  const e = createAuxiliaryBones(cleanSkeleton(), 'upperArm_L', 'end');
  assert.equal(e.status, 'pass');
  assert.deepEqual(e.after.created, ['upperArm_L_end']);
  const eb = e.skeleton.bones.find((b) => b.name === 'upperArm_L_end');
  approxVec(eb.pos, [-0.48, 1.4, 0], 1e-6, 'end head = tail nguon');
  assert.equal(eb.parent, 'upperArm_L');
});
check('buoc 2: pattern la / count sai / nguon sai thi fail ro', () => {
  assert.equal(createAuxiliaryBones(cleanSkeleton(), 'upperArm_L', 'xoan').status, 'fail');
  assert.match(createAuxiliaryBones(cleanSkeleton(), 'upperArm_L', 'xoan').errors[0], /twist, helper, end/);
  assert.equal(createAuxiliaryBones(cleanSkeleton(), 'upperArm_L', 'twist', { count: 0 }).status, 'fail');
  assert.equal(createAuxiliaryBones(cleanSkeleton(), 'khong-co', 'helper').status, 'fail');
});

// --- Buoc 3/4: Head/Tail ------------------------------------------------------
check('buoc 3: dat head dung toa do, cay con dich theo, length khong doi', () => {
  const r = setBoneHeadStep(cleanSkeleton(), 'upperArm_L', [-0.25, 1.45, 0.05]);
  assert.equal(r.status, 'pass');
  approxVec(r.before.head, [-0.2, 1.4, 0], 1e-9, 'head truoc');
  approxVec(r.after.head, [-0.25, 1.45, 0.05], 1e-9, 'head sau');
  assert.equal(r.after.lengthMm, 280);
  assert.equal(r.before.lengthMm, 280);
  const child = r.skeleton.bones.find((b) => b.name === 'lowerArm_L');
  approxVec(child.pos, [-0.53, 1.45, 0.05], 1e-9, 'con dich theo cung delta');
});
check('buoc 4: dat tail dung toa do, length doi theo, head khong doi', () => {
  const r = setBoneTailStep(cleanSkeleton(), 'upperArm_L', [-0.6, 1.4, 0]);
  assert.equal(r.status, 'pass');
  approxVec(r.before.tail, [-0.48, 1.4, 0], 1e-6, 'tail truoc');
  approxVec(r.after.tail, [-0.6, 1.4, 0], 1e-6, 'tail sau');
  assert.equal(r.before.lengthMm, 280);
  assert.equal(r.after.lengthMm, 400);
  approxVec(r.after.head, [-0.2, 1.4, 0], 1e-9, 'head khong doi');
  assert.equal(r.details.lengthDeltaMm, 120);
  const bad = setBoneTailStep(cleanSkeleton(), 'upperArm_L', [-0.2, 1.4, 0]);
  assert.equal(bad.status, 'fail');
  assert.match(bad.errors[0], /trùng head/);
});

// --- Buoc 5/6: Length/Roll ----------------------------------------------------
check('buoc 5: length tuyet doi + delta dung so mm', () => {
  const r = adjustBoneLengthStep(cleanSkeleton(), 'upperArm_L', { lengthMm: 350 });
  assert.equal(r.status, 'pass');
  assert.equal(r.before.lengthMm, 280);
  assert.equal(r.after.lengthMm, 350);
  assert.equal(r.details.deltaMm, 70);
  const d = adjustBoneLengthStep(cleanSkeleton(), 'upperArm_L', { deltaMm: -80 });
  assert.equal(d.after.lengthMm, 200);
  assert.equal(adjustBoneLengthStep(cleanSkeleton(), 'upperArm_L', { lengthMm: 0 }).status, 'fail');
  assert.equal(adjustBoneLengthStep(cleanSkeleton(), 'upperArm_L', {}).status, 'fail');
});
check('buoc 6: roll tuyet doi + delta dung so do, co wrap', () => {
  const r = adjustBoneRollStep(cleanSkeleton(), 'upperArm_L', { rollDeg: 45 });
  assert.equal(r.status, 'pass');
  assert.equal(r.before.rollDeg, 10);
  assert.equal(r.after.rollDeg, 45);
  const d = adjustBoneRollStep(cleanSkeleton(), 'upperArm_L', { deltaDeg: 200 });
  assert.equal(d.after.rollDeg, -150); // 10+200=210 -> wrap -150
  assert.equal(adjustBoneRollStep(cleanSkeleton(), 'upperArm_L', {}).status, 'fail');
});

// --- Buoc 7: Parent -----------------------------------------------------------
check('buoc 7: dat parent dung + tra hierarchy, khong vong lap', () => {
  const r = setBoneParentStep(cleanSkeleton(), 'tail', 'spine');
  assert.equal(r.status, 'pass');
  assert.equal(r.after.parent, 'spine');
  assert.equal(r.after.parentMap.tail, 'spine');
  assert.equal(r.after.hierarchy.name, 'hips');
  const toRoot = setBoneParentStep(cleanSkeleton(), 'tail', null);
  assert.equal(toRoot.status, 'pass');
  assert.equal(toRoot.after.parent, null);
});
check('buoc 7: co tinh dat vong lap phai fail dung + loi ro chuoi vong', () => {
  // spine -> hand_L: hand_L la hau due cua spine nen tao vong.
  const cyc = findParentCycle(cleanSkeleton(), 'spine', 'hand_L');
  assert.ok(Array.isArray(cyc) && cyc.length > 0, 'findParentCycle phat hien vong');
  const r = setBoneParentStep(cleanSkeleton(), 'spine', 'hand_L');
  assert.equal(r.status, 'fail');
  assert.match(r.errors[0], /vòng lặp/);
  assert.match(r.errors[0], /spine/);
  assert.match(r.errors[0], /hand_L/);
  // Tu lam cha chinh minh + cha khong ton tai cung fail.
  assert.equal(setBoneParentStep(cleanSkeleton(), 'spine', 'spine').status, 'fail');
  assert.match(setBoneParentStep(cleanSkeleton(), 'spine', 'spine').errors[0], /chính nó/);
  assert.equal(setBoneParentStep(cleanSkeleton(), 'spine', 'khong-co').status, 'fail');
  // Khong co vong: dat parent ve root cu thi ok.
  assert.equal(findParentCycle(cleanSkeleton(), 'tail', 'spine'), null);
});

// --- Buoc 8: Connected --------------------------------------------------------
check('buoc 8: connected=true thi gap = 0 mm; disconnect giu gap', () => {
  const skel = cleanSkeleton();
  // Dich hand_L ra khoi tail lowerArm_L truoc.
  const moved = setBoneHeadStep(skel, 'hand_L', [-0.8, 1.4, 0]);
  assert.equal(moved.status, 'pass');
  const gapBefore = connectedGapMm(moved.skeleton, 'hand_L');
  approx(gapBefore, 60, 1e-6, 'gap truoc noi = 60 mm');
  const r = setBoneConnectedStep(moved.skeleton, 'hand_L', true);
  assert.equal(r.status, 'pass');
  assert.equal(r.before.gapMm, 60);
  assert.equal(r.after.gapMm, 0);
  assert.equal(r.after.connected, true);
  approxVec(boneHeadPos(r.skeleton, 'hand_L'), [-0.74, 1.4, 0], 1e-6, 'head con ve dung tail cha');
  const off = setBoneConnectedStep(r.skeleton, 'hand_L', false);
  assert.equal(off.status, 'pass');
  assert.equal(off.after.connected, false);
  assert.equal(off.after.gapMm, 0); // go co, giu nguyen vi tri
});
check('buoc 8: connected xuong khong co parent thi fail', () => {
  const r = setBoneConnectedStep(cleanSkeleton(), 'hips', true);
  assert.equal(r.status, 'fail');
  assert.match(r.errors[0], /không có parent/);
  assert.equal(connectedGapMm(cleanSkeleton(), 'hips'), null);
});

// --- Buoc 9: Deform -----------------------------------------------------------
check('buoc 9: toggle deform dung so luong + dong bo role', () => {
  const on = setBoneDeformStep(cleanSkeleton(), 'spine', true);
  assert.equal(on.status, 'pass');
  assert.equal(on.before.deformCount, 8);
  assert.equal(on.after.deformCount, 9);
  assert.equal(on.skeleton.bones.find((b) => b.name === 'spine').role, 'deform');
  const off = setBoneDeformStep(on.skeleton, 'upperArm_L', false);
  assert.equal(off.after.deformCount, 8);
  assert.equal(off.skeleton.bones.find((b) => b.name === 'upperArm_L').role, 'bone');
  assert.equal(off.skeleton.bones.find((b) => b.name === 'upperArm_L').deform, false);
});
check('buoc 9: khong co weights thi weightStatus unknown ro rang, khong bia', () => {
  const r = setBoneDeformStep(cleanSkeleton(), 'spine', true);
  assert.equal(r.status, 'pass');
  assert.equal(r.details.weightStatus, 'unknown');
  assert.equal(r.details.weightlessDeformBones, null);
  assert.match(r.details.warnings[0], /không có dữ liệu weight/);
});
check('buoc 9: co weights thi canh bao dung xuong deform khong weight', () => {
  const weights = { upperArm_L: 1.5, lowerArm_L: 2.0 }; // chi 2/9 xuong co weight
  const r = setBoneDeformStep(cleanSkeleton(), 'spine', true, { weights });
  assert.equal(r.details.weightStatus, 'checked');
  assert.ok(r.details.weightlessDeformBones.includes('spine'));
  assert.ok(r.details.weightlessDeformBones.includes('hand_L'));
  assert.ok(!r.details.weightlessDeformBones.includes('upperArm_L'));
  assert.equal(r.details.weightlessDeformBones.length, 7);
  // Dang per-vertex cung cong duoc.
  const perVertex = { 0: { spine: 0.5 }, 1: { spine: 0.5, upperArm_L: 1 } };
  const totals = sumWeightsPerBone(perVertex);
  assert.equal(totals.spine, 1);
  assert.equal(totals.upperArm_L, 1);
});

// --- Buoc 10: Huong xuong -----------------------------------------------------
check('buoc 10: skeleton sach thi pass, lech lon nhat 0 do', () => {
  const r = checkBoneDirections(cleanSkeleton());
  assert.equal(r.status, 'pass');
  assert.equal(r.before.maxDeviationDeg, 0);
  assert.deepEqual(r.before.misaligned, []);
  assert.equal(r.unit, 'deg');
});
check('buoc 10: aimDir sai thi do dung 90 do + fixTarget la khop con + sua ve 0', () => {
  const skel = cleanSkeleton();
  skel.bones.find((b) => b.name === 'upperArm_L').aimDir = [0, 1, 0]; // lech 90 do so voi huong ve khuỷu [-1,0,0]
  const r = checkBoneDirections(skel);
  assert.equal(r.status, 'fail');
  const entry = r.details.perBone.find((p) => p.bone === 'upperArm_L');
  approx(entry.deviationDeg, 90, 1e-6, 'lech aimDir 90 do');
  approxVec(entry.fixTarget, [-0.48, 1.4, 0], 1e-9, 'fixTarget = head khop con lowerArm_L');
  assert.deepEqual(r.before.misaligned, ['upperArm_L']);
  const fixed = checkBoneDirections(skel, { fix: true });
  assert.equal(fixed.status, 'pass');
  assert.equal(fixed.after.maxDeviationDeg, 0);
  assert.deepEqual(fixed.details.fixed, ['upperArm_L']);
  // Con khong bi dich (fix chi dat aimDir, khong xoay cay con).
  approxVec(boneHeadPos(fixed.skeleton, 'lowerArm_L'), [-0.48, 1.4, 0], 1e-9, 'con giu nguyen vi tri sau fix');
  // expectedDirs rieng cung do duoc.
  const exp = checkBoneDirections(cleanSkeleton(), { expectedDirs: { upperArm_L: [0, 1, 0] } });
  assert.equal(exp.status, 'fail');
  approx(exp.details.perBone.find((p) => p.bone === 'upperArm_L').deviationDeg, 90, 1e-6, 'lech so voi expectedDirs');
});
check('buoc 10: fixBoneDirections wrapper sua ve 0', () => {
  const skel = cleanSkeleton();
  skel.bones.find((b) => b.name === 'spine').aimDir = [1, 0, 0];
  const r = fixBoneDirections(skel);
  assert.equal(r.status, 'pass');
  assert.equal(r.after.maxDeviationDeg, 0);
});

// --- Buoc 11: Doi xung --------------------------------------------------------
check('buoc 11: skeleton doi xung thi pass, sai so 0', () => {
  const r = checkMirrorSymmetry(cleanSkeleton());
  assert.equal(r.status, 'pass');
  assert.equal(r.before.maxPosErrorMm, 0);
  assert.equal(r.before.maxLengthDiffMm, 0);
  assert.equal(r.before.maxRollDiffDeg, 0);
  assert.equal(r.details.pairs.length, 4); // arm x2 cap? — upper/lower/hand + leg = 4 cap
  assert.deepEqual(r.before.deviatedPairs, []);
});
check('buoc 11: lech doi xung do dung mm/do + goi y mirror + fix ve 0', () => {
  const skel = cleanSkeleton();
  const armR = skel.bones.find((b) => b.name === 'upperArm_R');
  armR.pos = [0.25, 1.4, 0]; // lech 50 mm so voi guong cua L (-0.2 -> +0.2)
  armR.rollDeg = 20; // guong cua L (10) la 10 theo module 88 -> lech 10 do
  armR.lengthM = 0.3; // lech 20 mm
  const r = checkMirrorSymmetry(skel);
  assert.equal(r.status, 'fail');
  const pair = r.details.pairs.find((p) => p.left === 'upperArm_L');
  approx(pair.posErrorMm, 50, 1e-6, 'sai so vi tri 50 mm');
  approx(pair.lengthDiffMm, 20, 1e-6, 'sai so dai 20 mm');
  approx(pair.rollDiffDeg, 10, 1e-6, 'sai so roll 10 do');
  assert.match(pair.fixHint, /mirror 'upperArm_L' sang 'upperArm_R'/);
  const fixed = checkMirrorSymmetry(skel, { fix: true });
  assert.equal(fixed.status, 'pass');
  assert.equal(fixed.after.maxPosErrorMm, 0);
  assert.equal(fixed.after.maxRollDiffDeg, 0);
  assert.deepEqual(fixed.details.fixed, ['upperArm_L→upperArm_R']);
  const fixedArm = fixed.skeleton.bones.find((b) => b.name === 'upperArm_R');
  approxVec(fixedArm.pos, [0.2, 1.4, 0], 1e-9, 'R ve dung guong cua L');
  assert.equal(fixedArm.rollDeg, 10);
});
check('buoc 11: fixMirrorSymmetry wrapper + xuong le khong tinh loi', () => {
  const skel = cleanSkeleton();
  skel.bones.find((b) => b.name === 'upperLeg_R').pos = [0.12, 1.0, 0];
  const r = fixMirrorSymmetry(skel);
  assert.equal(r.status, 'pass');
  assert.equal(r.after.maxPosErrorMm, 0);
  // 'tail' (khong hau to L/R) vao center, khong phai loi.
  assert.ok(r.details.center.includes('tail'));
  assert.ok(r.details.center.includes('hips'));
});

// --- Buoc 12: Hierarchy -------------------------------------------------------
check('buoc 12: skeleton sach thi pass 0 loi', () => {
  const r = checkHierarchy(cleanSkeleton());
  assert.equal(r.status, 'pass');
  assert.equal(r.before.errorCount, 0);
  assert.equal(r.before.warnCount, 0);
  assert.deepEqual(r.before.rows, []);
});
check('buoc 12: skeleton co tinh lam loi bat du 5 loai', () => {
  const r = checkHierarchy(brokenSkeleton());
  assert.equal(r.status, 'fail');
  const types = new Set(r.before.rows.map((row) => row.type));
  assert.deepEqual([...types].sort(), ['cycle', 'duplicate', 'missingParent', 'orphan', 'zeroLength']);
  for (const t of Object.keys(HIERARCHY_ERROR_TYPES)) assert.ok(types.has(t), `thieu loai ${t}`);
  assert.ok(r.before.rows.some((row) => row.bone === 'b' && row.type === 'zeroLength'));
  assert.ok(r.before.rows.some((row) => row.bone === 'd' && row.type === 'missingParent'));
  assert.ok(r.before.rows.some((row) => row.bone === 'a' && row.type === 'duplicate'));
  assert.ok(r.before.rows.some((row) => row.type === 'cycle'));
  assert.ok(r.before.rows.some((row) => row.bone === 'e' && row.type === 'orphan'));
  assert.ok(r.before.rows.every((row) => row.severity === 'error' || row.severity === 'warn'));
  assert.ok(r.before.rows.every((row) => typeof row.message === 'string' && row.message.length > 0));
});
check('buoc 12: fixHierarchy sua het 5 loai, do lai pass', () => {
  const { skeleton: fixed, fixed: fixedList } = fixHierarchy(brokenSkeleton());
  assert.ok(fixedList.length >= 5, `da sua ${fixedList.length} muc`);
  const after = checkHierarchy(fixed);
  assert.equal(after.status, 'pass');
  assert.equal(after.before.errorCount, 0);
  assert.equal(after.before.warnCount, 0);
  // Ten trung duoc doi ten, khong mat xuong.
  assert.equal(fixed.bones.length, 9);
  assert.equal(new Set(fixed.bones.map((b) => b.name)).size, 9);
  assert.ok(fixed.bones.some((b) => b.name === 'a_2'));
  // Length 0 duoc dat lai 0.1 m.
  assert.equal(fixed.bones.find((b) => b.name === 'b').lengthM, 0.1);
  // Parent thieu + root phu duoc gan ve root chinh.
  assert.equal(fixed.bones.find((b) => b.name === 'd').parent, 'root');
  assert.equal(fixed.bones.find((b) => b.name === 'e').parent, 'root');
  // Vong lap bi cat.
  assert.ok(!fixed.bones.some((b) => b.name === 'x' && b.parent === 'y' && fixed.bones.find((c) => c.name === 'y').parent === 'x'));
  // checkHierarchy fix=true cung ve pass + tra truoc/sau.
  const r = checkHierarchy(brokenSkeleton(), { fix: true });
  assert.equal(r.status, 'pass');
  assert.ok(r.before.errorCount > 0);
  assert.equal(r.after.errorCount, 0);
  assert.ok(r.details.fixed.length >= 5);
});

// --- runAll -------------------------------------------------------------------
check('runAll: skeleton sach + du opts thi pass 12/12, progress 100', () => {
  const r = runAllBoneSetupSteps(cleanSkeleton(), {
    deform: { controlNames: ['spine'] },
    aux: { source: 'tail', pattern: 'end' },
    head: { bone: 'tail', pos: [0, 1.0, -0.25] },
    tail: { bone: 'tail', pos: [0, 1.0, -0.55] },
    length: { bone: 'tail', lengthMm: 320 },
    roll: { bone: 'tail', rollDeg: 15 },
    parent: { bone: 'tail', parent: 'hips' },
    connected: { bone: 'tail', connected: false },
    deformToggle: { bone: 'tail', deform: true },
    directions: {},
    symmetry: {},
    hierarchy: {},
  });
  assert.equal(r.status, 'pass');
  assert.equal(r.summary.passed, 12);
  assert.equal(r.summary.failed, 0);
  assert.equal(r.summary.skipped, 0);
  assert.equal(r.progressPct, 100);
  assert.equal(r.stoppedAtStep, null);
  assert.deepEqual(r.steps.map((s) => s.progressPct), [8, 17, 25, 33, 42, 50, 58, 67, 75, 83, 92, 100]);
  assert.ok(r.steps.every((s) => ['pass', 'fail', 'skipped'].includes(s.status)));
  assert.ok(r.steps.every((s) => typeof s.before !== 'undefined' && 'unit' in s));
  // Ket qua tich luy: deform + end + tail dai 320 mm + roll 15.
  assert.ok(r.skeleton.bones.some((b) => b.name === 'spine_DEF'));
  assert.ok(r.skeleton.bones.some((b) => b.name === 'tail_end'));
  assert.equal(boneLengthMm(r.skeleton, 'tail'), 320);
  assert.equal(r.skeleton.bones.find((b) => b.name === 'tail').rollDeg, 15);
});
check('runAll: khong truyen opts thi buoc 1-9 skipped, buoc 10-12 chay', () => {
  const r = runAllBoneSetupSteps(cleanSkeleton(), {});
  assert.equal(r.status, 'pass');
  assert.equal(r.summary.skipped, 9);
  assert.equal(r.summary.passed, 3);
  assert.deepEqual(r.steps.slice(0, 9).map((s) => s.status), Array(9).fill('skipped'));
  assert.deepEqual(r.steps.slice(9).map((s) => s.status), ['pass', 'pass', 'pass']);
});
check('runAll: skeleton loi thi dung o buoc loi + tra ro buoc nao', () => {
  // Le doi xung -> dung o buoc 11 (buoc 10 pass).
  const skel = cleanSkeleton();
  skel.bones.find((b) => b.name === 'upperArm_R').pos = [0.25, 1.4, 0];
  const r = runAllBoneSetupSteps(skel, {});
  assert.equal(r.status, 'fail');
  assert.equal(r.stoppedAtStep.step, 11);
  assert.equal(r.stoppedAtStep.id, 'checkSymmetry');
  assert.equal(r.steps.length, 11);
  assert.equal(r.summary.failed, 1);
  // Vong lap o buoc 7 -> dung ngay buoc 7, khong chay tiep.
  const r2 = runAllBoneSetupSteps(cleanSkeleton(), {
    parent: { bone: 'spine', parent: 'hand_L' },
  });
  assert.equal(r2.status, 'fail');
  assert.equal(r2.stoppedAtStep.step, 7);
  assert.equal(r2.steps.length, 7);
  assert.match(r2.stoppedAtStep.errors[0], /vòng lặp/);
});
check('runAll: fix=true o buoc 10-12 thi vuot qua skeleton loi', () => {
  const skel = cleanSkeleton();
  skel.bones.find((b) => b.name === 'upperArm_L').aimDir = [0, 1, 0];
  skel.bones.find((b) => b.name === 'upperArm_R').pos = [0.25, 1.4, 0];
  const r = runAllBoneSetupSteps(skel, {
    directions: { fix: true },
    symmetry: { fix: true },
    hierarchy: { fix: true },
  });
  assert.equal(r.status, 'pass');
  assert.equal(r.summary.passed, 3);
  assert.equal(r.steps[9].status, 'pass');
  assert.equal(r.steps[10].status, 'pass');
});

// --- Khong mutate input -------------------------------------------------------
check('khong mutate: moi buoc tra ban copy, input giu nguyen', () => {
  const skel = cleanSkeleton();
  const snapshot = JSON.stringify(skel);
  createDeformBones(skel, ['spine']);
  createAuxiliaryBones(skel, 'upperArm_L', 'twist', { count: 2 });
  setBoneHeadStep(skel, 'spine', [0, 1.2, 0]);
  setBoneParentStep(skel, 'tail', 'spine');
  setBoneDeformStep(skel, 'spine', true);
  checkBoneDirections(skel, { fix: true });
  checkMirrorSymmetry(skel, { fix: true });
  checkHierarchy(skel, { fix: true });
  runAllBoneSetupSteps(skel, { deform: { controlNames: ['spine'] } });
  assert.equal(JSON.stringify(skel), snapshot);
});

// ===========================================================================
console.log('');
console.log(`TEST 95-bone-setup: ${pass} passed, ${fail} failed (total ${pass + fail})`);
if (fail > 0) {
  console.log('FAILURES:');
  for (const name of failures) console.log(`  - ${name}`);
  process.exit(1);
}
