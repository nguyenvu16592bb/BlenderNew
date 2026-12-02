// tests/test-105-bone-edit-generate.mjs — RIGA 2.4 CUA SO BONE EDIT & GENERATE (module 105)
// Node-only, khong browser, khong three that. Chay: node tests/test-105-bone-edit-generate.mjs
// Exit 1 khi co FAIL. Do that (mm/do), khong chi "ton tai":
//   disconnect/parent/unparent giu vi tri the gioi dung (sai so 0 mm), parent
//   tao vong lap bi chan + bao ro chuoi vong; edit doi du 4 gia tri + undo ve
//   dung; move/rotate/scale do dung truoc/sau; align goc lech ve 0 do;
//   roll/orient dung gia tri dat; generate chain/spine/arm/leg/finger dem dung
//   so xuong + tong do dai dung; undo sau moi thao tac ve dung trang thai truoc;
//   runAllBoneEditGenerate 15/15 pass; khong mutate input.
import assert from 'node:assert/strict';

import {
  BONE_EDIT_GENERATE_WINDOW, BONE_EDIT_GENERATE_ITEMS, FINGER_DEFS_105,
  createDemoSkeleton105,
  disconnectBoneEdit, parentBoneEdit, unparentBoneEdit, editBone,
  moveBone, rotateBone, scaleBone, alignBone, rollBoneEdit, orientBone,
  generateChain, generateSpine, generateArm, generateLeg, generateFinger,
  undoBoneEdit, createBoneEditSession, applyBoneEdit, undoLastBoneEdit,
  runAllBoneEditGenerate,
  boneDirectionVec, boneTailPos, boneWorldPosMm, angleBetweenDeg,
} from '../js/riga2/105-bone-edit-generate.js';
import { normalizeSkeleton } from '../js/riga2/27-bone-factory.js';

// normalizeSkeleton (27) them truong side mac dinh vao moi xuong: so sanh
// skeleton phai qua dang chuan hoa, khong so raw (raw khong co side).
const normSkel = (skel) => normalizeSkeleton(skel).skeleton;
const sameSkel = (a, b, msg) => assert.deepEqual(normSkel(a), normSkel(b), msg);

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
  assert.equal(a.length, b.length, `${label}: do dai vec khac`);
  a.forEach((v, i) => approx(v, b[i], tol, `${label}[${i}]`));
};
const fresh = () => createDemoSkeleton105();
const bone = (skel, name) => skel.bones.find((b) => b.name === name);

// ===========================================================================
// CUA SO + SKELETON MAU
// ===========================================================================
check('105 cua so: 15 muc, tab RIGA 2.3, id bone-edit-generate, thu tu dung', () => {
  assert.equal(BONE_EDIT_GENERATE_WINDOW.id, 'bone-edit-generate');
  assert.equal(BONE_EDIT_GENERATE_WINDOW.tab, 'RIGA 2.3');
  assert.equal(BONE_EDIT_GENERATE_WINDOW.items, 15);
  assert.equal(BONE_EDIT_GENERATE_ITEMS.length, 15);
  assert.deepEqual(BONE_EDIT_GENERATE_ITEMS.map((i) => i.id), [
    'disconnect', 'parent', 'unparent', 'edit', 'move', 'rotate', 'scale',
    'align', 'roll', 'orient', 'chain', 'spine', 'arm', 'leg', 'finger',
  ]);
  assert.deepEqual(BONE_EDIT_GENERATE_ITEMS.map((i) => i.num), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  assert.equal(BONE_EDIT_GENERATE_WINDOW.sections.length, 2);
  assert.equal(BONE_EDIT_GENERATE_WINDOW.sections[0].items.length, 10, 'nhom Edit: 10 muc');
  assert.equal(BONE_EDIT_GENERATE_WINDOW.sections[1].items.length, 5, 'nhom Generate: 5 muc');
  console.log(`  (15 muc: ${BONE_EDIT_GENERATE_ITEMS.map((i) => i.name).join(' | ')})`);
});

check('105 skeleton mau: 20 xuong, spine noi lien hips (gap 0 mm), tay/chan doc than', () => {
  const s = fresh();
  assert.equal(s.bones.length, 20);
  assert.equal(bone(s, 'spine').parent, 'hips');
  assert.equal(bone(s, 'spine').connected, true);
  approxVec(bone(s, 'spine').pos, [0, 1.05, 0], 1e-9, 'spine head');
  approxVec(boneTailPos(s, 'hips'), [0, 1.05, 0], 1e-9, 'hips tail = spine head');
  approxVec(boneTailPos(s, 'spine'), [0, 1.25, 0], 1e-9, 'spine tail = chest head');
  approxVec(boneTailPos(s, 'chest'), [0, 1.45, 0], 1e-9, 'chest tail = neck head');
  approxVec(boneTailPos(s, 'neck'), [0, 1.53, 0], 1e-9, 'neck tail = head head');
  approxVec(boneTailPos(s, 'upperArm_L'), [-0.24, 1.14, 0], 1e-9, 'upperArm_L tail = lowerArm_L head');
  approxVec(boneTailPos(s, 'lowerArm_L'), [-0.24, 0.88, 0], 1e-9, 'lowerArm_L tail = hand_L head');
  approxVec(boneTailPos(s, 'upperLeg_L'), [-0.1, 0.5, 0], 1e-9, 'upperLeg_L tail = lowerLeg_L head');
});

// ===========================================================================
// 1. DISCONNECT
// ===========================================================================
check('105 muc 1: Disconnect spine — connected true→false, vi tri the gioi sai so 0 mm, gap 0 mm', () => {
  const s = fresh();
  const r = disconnectBoneEdit(s, 'spine');
  assert.equal(r.status, 'pass');
  assert.equal(r.before.connected, true);
  assert.equal(r.after.connected, false);
  assert.equal(r.after.parent, 'hips', 'disconnect giu parent');
  assert.deepEqual(r.after.worldPosMm, r.before.worldPosMm, 'world pos truoc = sau');
  assert.equal(r.details.worldPosErrorMm, 0, 'sai so vi tri the gioi = 0 mm');
  assert.equal(r.before.gapMm, 0, 'gap truoc = 0 mm (head = tail cha)');
  assert.equal(r.after.gapMm, 0, 'gap sau = 0 mm');
  assert.equal(bone(r.skeleton, 'spine').connected, false);
  assert.equal(r.unit, 'mm');
  const u = undoBoneEdit(r);
  assert.equal(u.status, 'pass');
  sameSkel(u.skeleton, s, 'undo disconnect ve dung skeleton goc');
  console.log(`  (spine: connected ${r.before.connected}→${r.after.connected}, worldPosError ${r.details.worldPosErrorMm} mm)`);
});

check('105 muc 1: Disconnect xuong khong ton tai thi fail, skeleton giu nguyen', () => {
  const s = fresh();
  const r = disconnectBoneEdit(s, 'khong_co');
  assert.equal(r.status, 'fail');
  assert.ok(r.errors[0].includes('không có xương'), `loi phai ro: ${r.errors[0]}`);
  sameSkel(r.skeleton, s, 'fail thi skeleton giu nguyen');
});

// ===========================================================================
// 2. PARENT
// ===========================================================================
check('105 muc 2: Parent neck → spine — doi cha, vi tri the gioi sai so 0 mm', () => {
  const s = fresh();
  const r = parentBoneEdit(s, 'neck', 'spine');
  assert.equal(r.status, 'pass');
  assert.equal(r.before.parent, 'chest');
  assert.equal(r.after.parent, 'spine');
  assert.deepEqual(r.after.worldPosMm, r.before.worldPosMm);
  assert.equal(r.details.worldPosErrorMm, 0);
  assert.equal(bone(r.skeleton, 'neck').parent, 'spine');
  assert.equal(bone(r.skeleton, 'head').parent, 'neck', 'con cua neck khong doi');
  const u = undoBoneEdit(r);
  sameSkel(u.skeleton, s, 'undo parent ve dung skeleton goc');
  console.log(`  (neck: parent ${r.before.parent} → ${r.after.parent}, worldPosError ${r.details.worldPosErrorMm} mm)`);
});

check('105 muc 2: Parent tao vong lap bi chan — hips → spine fail + bao ro chuoi vong', () => {
  const s = fresh();
  // spine nam trong cay con cua hips (hips→spine→chest→neck→head).
  const r = parentBoneEdit(s, 'hips', 'spine');
  assert.equal(r.status, 'fail');
  assert.ok(r.errors[0].includes('vòng lặp'), `loi phai noi vong lap: ${r.errors[0]}`);
  assert.ok(r.errors[0].includes('hips'), 'loi phai neu ten xuong');
  assert.deepEqual(r.details.cycle, ['spine', 'hips'], `chuoi vong: ${JSON.stringify(r.details.cycle)}`);
  sameSkel(r.skeleton, s, 'fail vong lap thi skeleton giu nguyen');
  // Tu lam cha cua chinh minh cung bi chan.
  const self = parentBoneEdit(s, 'spine', 'spine');
  assert.equal(self.status, 'fail');
  assert.ok(self.errors[0].includes('chính nó'), `tu lam cha phai bao ro: ${self.errors[0]}`);
  // Cha khong ton tai thi fail ro.
  const noDad = parentBoneEdit(s, 'spine', 'khong_co');
  assert.equal(noDad.status, 'fail');
  assert.ok(noDad.errors[0].includes('không có xương cha'));
  console.log(`  (vong hips→spine chan dung, chuoi: ${r.details.cycle.join(' -> ')})`);
});

// ===========================================================================
// 3. UNPARENT
// ===========================================================================
check('105 muc 3: Unparent neck — parent → null, vi tri the gioi sai so 0 mm, con giu nguyen', () => {
  const s = fresh();
  const r = unparentBoneEdit(s, 'neck');
  assert.equal(r.status, 'pass');
  assert.equal(r.before.parent, 'chest');
  assert.equal(r.after.parent, null);
  assert.deepEqual(r.after.worldPosMm, r.before.worldPosMm);
  assert.equal(r.details.worldPosErrorMm, 0);
  assert.equal(bone(r.skeleton, 'head').parent, 'neck', 'head van la con cua neck');
  const u = undoBoneEdit(r);
  sameSkel(u.skeleton, s, 'undo unparent ve dung skeleton goc');
  // Unparent xuong da la root thi pass nhung khong doi gi.
  const root = unparentBoneEdit(s, 'root');
  assert.equal(root.status, 'pass');
  assert.equal(root.after.parent, null);
  sameSkel(root.skeleton, s);
  console.log(`  (neck: parent ${r.before.parent} → null, worldPosError ${r.details.worldPosErrorMm} mm)`);
});

// ===========================================================================
// 4. EDIT
// ===========================================================================
check('105 muc 4: Edit head — doi du 4 gia tri (ten + head + tail/length + roll) trong 1 lan goi', () => {
  const s = fresh();
  const r = editBone(s, 'head', { newName: 'skull', head: [0, 1.54, 0], tail: [0, 1.76, 0], rollDeg: 15 });
  assert.equal(r.status, 'pass');
  assert.equal(r.before.name, 'head');
  assert.equal(r.after.name, 'skull');
  approxVec(r.before.head, [0, 1.53, 0], 1e-9, 'head truoc');
  approxVec(r.after.head, [0, 1.54, 0], 1e-9, 'head sau');
  approxVec(r.after.tail, [0, 1.76, 0], 1e-9, 'tail sau');
  assert.equal(r.before.lengthMm, 220);
  assert.equal(r.after.lengthMm, 220, 'length tu tail: |1.76-1.54| = 0.22 m');
  assert.equal(r.before.rollDeg, 0);
  assert.equal(r.after.rollDeg, 15);
  assert.equal(bone(r.skeleton, 'skull').parent, 'neck', 'doi ten giu parent');
  assert.equal(bone(r.skeleton, 'skull'), bone(r.skeleton, 'skull'));
  assert.equal(r.skeleton.bones.some((b) => b.name === 'head'), false, 'ten cu head bien mat');
  assert.equal(r.details.renamedFrom, 'head');
  const u = undoBoneEdit(r);
  sameSkel(u.skeleton, s, 'undo edit ve dung skeleton goc (ca ten head)');
  console.log(`  (head→skull: head [0,1.53,0]→[0,1.54,0], tail [0,1.76,0], length 220 mm, roll 0°→15°)`);
});

check('105 muc 4: Edit chi lengthMm (khong tail) thi doi length, tail dich theo; tail+length thi length bi bo qua + warning', () => {
  const s = fresh();
  const r = editBone(s, 'upperArm_L', { lengthMm: 300 });
  assert.equal(r.status, 'pass');
  assert.equal(r.after.lengthMm, 300);
  approxVec(r.after.tail, [-0.24, 1.12, 0], 1e-9, 'tail dich theo length moi');
  approxVec(bone(r.skeleton, 'lowerArm_L').pos, [-0.24, 1.12, 0], 1e-9, 'con dich theo tail moi');
  const both = editBone(s, 'upperArm_L', { tail: [-0.24, 1.10, 0], lengthMm: 999 });
  assert.equal(both.status, 'pass');
  assert.equal(both.after.lengthMm, 320, 'tail thang: |1.42-1.10| = 0.32 m, khong phai 999 mm');
  assert.ok(both.details.warnings.some((w) => w.includes('bỏ qua')), `phai co warning: ${both.details.warnings}`);
  assert.equal(editBone(s, 'head', { lengthMm: 0 }).status, 'fail');
  assert.equal(editBone(s, 'head', { newName: 'spine' }).status, 'fail', 'doi ten trung thi fail');
  console.log(`  (length 280→300 mm, tail dich theo; tail+length: length 999 mm bi bo qua, warning dung)`);
});

// ===========================================================================
// 5. MOVE
// ===========================================================================
check('105 muc 5: Move spine — do dung delta mm, xuong con di theo cung delta', () => {
  const s = fresh();
  const r = moveBone(s, 'spine', [0, 1.06, 0.01]);
  assert.equal(r.status, 'pass');
  approxVec(r.before.head, [0, 1.05, 0], 1e-9, 'head truoc');
  approxVec(r.after.head, [0, 1.06, 0.01], 1e-9, 'head sau dung toa do nhap');
  approx(r.details.deltaMm, 14.142, 1e-3, 'delta = sqrt(10^2+10^2) = 14.142 mm');
  assert.equal(r.details.childrenCount, 11, '11 xuong con di theo (chest + neck + head + 2 tay)');
  for (const c of r.details.childrenMoved) {
    approx(c.deltaMm, r.details.deltaMm, 1e-6, `con ${c.name} dich cung delta`);
  }
  approxVec(bone(r.skeleton, 'chest').pos, [0, 1.26, 0.01], 1e-9, 'chest dich theo +[0,0.01,0.01]');
  approxVec(bone(r.skeleton, 'neck').pos, [0, 1.46, 0.01], 1e-9, 'neck dich theo');
  const u = undoBoneEdit(r);
  sameSkel(u.skeleton, s, 'undo move ve dung skeleton goc');
  assert.equal(moveBone(s, 'khong_co', [0, 0, 0]).status, 'fail');
  console.log(`  (spine dời ${r.details.deltaMm} mm, 9 con đi theo cùng delta)`);
});

// ===========================================================================
// 6. ROTATE
// ===========================================================================
check('105 muc 6: Rotate lowerArm_L [0,0,30] — rotationDeg dung, huong doi dung 30 do, tay di theo', () => {
  const s = fresh();
  const dirBefore = boneDirectionVec(s, 'lowerArm_L');
  approxVec(dirBefore, [0, -1, 0], 1e-9, 'huong truoc [0,-1,0]');
  const r = rotateBone(s, 'lowerArm_L', [0, 0, 30]);
  assert.equal(r.status, 'pass');
  assert.deepEqual(r.after.rotationDeg, [0, 0, 30]);
  approx(r.details.angleChangedDeg, 30, 1e-6, 'huong doi 30 do');
  approxVec(r.after.direction, [0.5, -0.866025, 0], 1e-6, 'huong sau = Rz(30°)*[0,-1,0]');
  approxVec(bone(r.skeleton, 'lowerArm_L').pos, [-0.24, 1.14, 0], 1e-9, 'head giu nguyen');
  // hand xoay quanh head lowerArm: [0,-0.26,0] -> Rz(30°)*[0,-0.26,0] = [0.13,-0.2252,0].
  approxVec(bone(r.skeleton, 'hand_L').pos, [-0.11, 0.914833, 0], 1e-6, 'hand xoay theo quanh head');
  approx(r.details.angleChangedDeg, angleBetweenDeg(dirBefore, r.after.direction), 1e-3, 'goc do = goc giua 2 huong');
  const u = undoBoneEdit(r);
  sameSkel(u.skeleton, s, 'undo rotate ve dung skeleton goc');
  assert.equal(rotateBone(s, 'khong_co', [0, 0, 30]).status, 'fail');
  console.log(`  (lowerArm_L xoay 30° quanh Z: hướng [0,-1,0]→[0.5,-0.866,0], hand → [-0.11, 0.9148, 0])`);
});

// ===========================================================================
// 7. SCALE
// ===========================================================================
check('105 muc 7: Scale lowerArm_L [1,1.2,1] — scale dung, length 260→312 mm, tay dich theo', () => {
  const s = fresh();
  const r = scaleBone(s, 'lowerArm_L', [1, 1.2, 1]);
  assert.equal(r.status, 'pass');
  assert.deepEqual(r.before.scale, [1, 1, 1]);
  assert.deepEqual(r.after.scale, [1, 1.2, 1]);
  assert.equal(r.before.lengthMm, 260);
  assert.equal(r.after.lengthMm, 312, 'length nhan ti le Y 1.2');
  assert.equal(r.details.lengthDeltaMm, 52);
  approxVec(bone(r.skeleton, 'hand_L').pos, [-0.24, 0.828, 0], 1e-9, 'hand dich theo ti le Y (offset -0.26 → -0.312)');
  approxVec(bone(r.skeleton, 'lowerArm_L').pos, [-0.24, 1.14, 0], 1e-9, 'head giu nguyen');
  const u = undoBoneEdit(r);
  sameSkel(u.skeleton, s, 'undo scale ve dung skeleton goc');
  assert.equal(scaleBone(s, 'lowerArm_L', [1, 0, 1]).status, 'fail', 'scale 0 thi fail');
  assert.equal(scaleBone(s, 'lowerArm_L', [1, -1, 1]).status, 'fail', 'scale am thi fail');
  console.log(`  (lowerArm_L scale [1,1.2,1]: length 260→312 mm, hand → [-0.24, 0.828, 0])`);
});

// ===========================================================================
// 8. ALIGN
// ===========================================================================
check('105 muc 8: Align lowerArm_L theo parent — goc lech 30 do → 0 do sau khi xoay truoc', () => {
  const s = fresh();
  const rotated = rotateBone(s, 'lowerArm_L', [0, 0, 30]).skeleton;
  const before = angleBetweenDeg(boneDirectionVec(rotated, 'lowerArm_L'), boneDirectionVec(rotated, 'upperArm_L'));
  approx(before, 30, 1e-6, 'truoc can: lech 30 do so voi cha');
  const r = alignBone(rotated, 'lowerArm_L', 'parent');
  assert.equal(r.status, 'pass');
  approx(r.before.angleToTargetDeg, 30, 1e-6, 'before = 30 do');
  approx(r.after.angleToTargetDeg, 0, 1e-6, 'sau can = 0 do');
  approxVec(r.after.direction, [0, -1, 0], 1e-6, 'huong sau = huong cha [0,-1,0]');
  const u = undoBoneEdit(r);
  sameSkel(u.skeleton, rotated, 'undo align ve dung trang thai truoc can');
  console.log(`  (lowerArm_L can theo cha: lệch ${r.before.angleToTargetDeg}° → ${r.after.angleToTargetDeg}°)`);
});

check('105 muc 8: Align theo truc X — huong ve [1,0,0], goc ve 0; align xuong khong cha thi fail', () => {
  const s = fresh();
  const r = alignBone(s, 'lowerArm_L', 'axis', { axis: 'X' });
  assert.equal(r.status, 'pass');
  approx(r.before.angleToTargetDeg, 90, 1e-6, 'truoc can: [0,-1,0] lech truc X 90 do');
  approx(r.after.angleToTargetDeg, 0, 1e-6, 'sau can = 0 do');
  approxVec(r.after.direction, [1, 0, 0], 1e-6, 'huong sau = [1,0,0]');
  assert.equal(alignBone(s, 'root', 'parent').status, 'fail', 'root khong co cha thi fail');
  assert.equal(alignBone(s, 'hand_L', 'child').status, 'fail', 'hand khong co con thi fail');
  assert.equal(alignBone(s, 'lowerArm_L', 'sai').status, 'fail', 'mode sai thi fail');
  console.log(`  (lowerArm_L can theo truc X: lệch 90° → 0°, hướng [1,0,0])`);
});

check('105 muc 8: Align theo khop con — upperArm_L can theo lowerArm_L (huong xuong duoi)', () => {
  const s = fresh();
  const r = alignBone(s, 'upperArm_L', 'child');
  assert.equal(r.status, 'pass');
  // upperArm huong [0,-1,0] (toi lowerArm), khop con cung huong do -> da thang san.
  approx(r.before.angleToTargetDeg, 0, 1e-6, 'da thang san (0 do)');
  approx(r.after.angleToTargetDeg, 0, 1e-6, 'sau can van 0 do');
  sameSkel(r.skeleton, s, 'da thang thi khong doi skeleton');
});

// ===========================================================================
// 9. ROLL
// ===========================================================================
check('105 muc 9: Roll neck 45 do — roll dung gia tri dat, tra truc xoay = huong xuong', () => {
  const s = fresh();
  const r = rollBoneEdit(s, 'neck', 45);
  assert.equal(r.status, 'pass');
  assert.equal(r.before.rollDeg, 0);
  assert.equal(r.after.rollDeg, 45);
  assert.equal(r.details.deltaDeg, 45);
  assert.deepEqual(r.details.rotationAxis, [0, 1, 0], 'truc xoay = huong neck [0,1,0]');
  assert.equal(bone(r.skeleton, 'neck').rollDeg, 45);
  const wrapped = rollBoneEdit(s, 'neck', 200);
  assert.equal(wrapped.after.rollDeg, -160, 'roll 200 do wrap ve -160 do');
  const u = undoBoneEdit(r);
  sameSkel(u.skeleton, s, 'undo roll ve dung skeleton goc');
  console.log(`  (neck roll 0°→45°, trục xoay [0,1,0]; roll 200° wrap → -160°)`);
});

// ===========================================================================
// 10. ORIENT
// ===========================================================================
check('105 muc 10: Orient upperLeg_L theo truc Y — huong [0,-1,0] → [0,1,0]', () => {
  const s = fresh();
  const r = orientBone(s, 'upperLeg_L', 'Y');
  assert.equal(r.status, 'pass');
  approxVec(r.before.direction, [0, -1, 0], 1e-9, 'huong truoc [0,-1,0]');
  approxVec(r.after.direction, [0, 1, 0], 1e-6, 'huong sau [0,1,0]');
  approx(r.details.rotationAngleDeg, 180, 1e-6, 'xoay 180 do (nguoc huong)');
  assert.equal(r.after.axis, 'Y');
  const u = undoBoneEdit(r);
  sameSkel(u.skeleton, s, 'undo orient ve dung skeleton goc');
  const x = orientBone(s, 'upperLeg_L', 'X');
  approxVec(x.after.direction, [1, 0, 0], 1e-6, 'orient truc X → [1,0,0]');
  assert.equal(orientBone(s, 'upperLeg_L', 'W').status, 'fail', 'truc W thi fail');
  console.log(`  (upperLeg_L orient Y: [0,-1,0]→[0,1,0], xoay 180°; orient X → [1,0,0])`);
});

// ===========================================================================
// 11. GENERATE CHAIN
// ===========================================================================
check('105 muc 11: Generate Chain — 3 dot x 100 mm = 300 mm, ten chain_1..3, noi nhau', () => {
  const s = fresh();
  const r = generateChain(s, { namePrefix: 'chain', count: 3, segmentLengthMm: 100, direction: [0, 1, 0], startPos: [0, 0, 0] });
  assert.equal(r.status, 'pass');
  assert.equal(r.after.createdCount, 3);
  assert.deepEqual(r.after.created, ['chain_1', 'chain_2', 'chain_3']);
  assert.equal(r.after.totalLengthMm, 300);
  assert.equal(r.after.boneCount, 23, '20 + 3 = 23 xuong');
  approxVec(r.after.firstHead, [0, 0, 0], 1e-9, 'dot 1 o startPos');
  approxVec(r.after.lastTail, [0, 0.3, 0], 1e-9, 'tail dot cuoi = 0.3 m');
  assert.equal(bone(r.skeleton, 'chain_2').parent, 'chain_1');
  assert.equal(bone(r.skeleton, 'chain_3').parent, 'chain_2');
  assert.equal(bone(r.skeleton, 'chain_1').parent, null);
  const u = undoBoneEdit(r);
  sameSkel(u.skeleton, s, 'undo generate chain ve dung skeleton goc');
  assert.equal(generateChain(s, { namePrefix: 'chain', count: 0 }).status, 'fail', 'count 0 thi fail');
  assert.equal(generateChain(s, { namePrefix: 'chain', count: 2, segmentLengthMm: 0 }).status, 'fail', 'do dai 0 thi fail');
  console.log(`  (chain 3 đốt x 100 mm = 300 mm, tail cuối [0, 0.3, 0])`);
});

// ===========================================================================
// 12. GENERATE SPINE
// ===========================================================================
check('105 muc 12: Generate Spine — 4 dot song hong→co, tong 500 mm, sai so dau cuoi 0 mm', () => {
  const s = fresh();
  const r = generateSpine(s, { segments: 4, hipPos: [0, 0.95, 0], neckPos: [0, 1.45, 0], namePrefix: 'genSpine' });
  assert.equal(r.status, 'pass');
  assert.equal(r.after.createdCount, 4);
  assert.deepEqual(r.after.created, ['genSpine_1', 'genSpine_2', 'genSpine_3', 'genSpine_4']);
  assert.equal(r.after.totalLengthMm, 500, '|1.45-0.95| = 0.5 m');
  assert.equal(r.details.segmentLengthMm, 125, 'moi dot 125 mm');
  assert.equal(r.after.endErrorMm, 0, 'tail dot cuoi trung co (sai so 0 mm)');
  approxVec(r.after.firstHead, [0, 0.95, 0], 1e-9, 'dot 1 o hong');
  approxVec(r.after.lastTail, [0, 1.45, 0], 1e-9, 'tail dot cuoi o co');
  const u = undoBoneEdit(r);
  sameSkel(u.skeleton, s, 'undo generate spine ve dung skeleton goc');
  assert.equal(generateSpine(s, { segments: 4, hipPos: [0, 1, 0], neckPos: [0, 1, 0] }).status, 'fail', 'hong trung co thi fail');
  console.log(`  (spine 4 đốt, hông [0,0.95,0]→cổ [0,1.45,0], 500 mm, mỗi đốt 125 mm)`);
});

// ===========================================================================
// 13. GENERATE ARM
// ===========================================================================
check('105 muc 13: Generate Arm ca 2 ben — 28 xuong (moi ben 14), vi tri vai/khuyu/co tay dung', () => {
  const s = fresh();
  const r = generateArm(s, { side: 'both', heightM: 1.7, namePrefix: 'genArm' });
  assert.equal(r.status, 'pass');
  assert.equal(r.after.createdCount, 28, '2 ben x 14 = 28');
  assert.deepEqual(r.after.perSide, { L: 14, R: 14 }, 'moi ben: vai + 2 doan tay + ban tay + 5 ngon x 2 dot = 14');
  assert.equal(r.after.boneCount, 48, '20 + 28 = 48');
  approxVec(r.details.joints.shoulder_L, [-0.22, 1.42, 0], 1e-9, 'vai L');
  approxVec(r.details.joints.elbow_L, [-0.26, 1.14, 0], 1e-9, 'khuỷu L');
  approxVec(r.details.joints.wrist_L, [-0.26, 0.88, 0], 1e-9, 'cổ tay L');
  approxVec(r.details.joints.shoulder_R, [0.22, 1.42, 0], 1e-9, 'vai R doi xung');
  assert.equal(bone(r.skeleton, 'genArm_upperArm_L').lengthM, Math.hypot(0.04, 0.28), 'upperArm dai = |vai-khuyu|');
  assert.equal(bone(r.skeleton, 'genArm_index_L_1').parent, 'genArm_hand_L', 'ngon index goc gan vao ban tay');
  assert.equal(bone(r.skeleton, 'genArm_index_L_2').parent, 'genArm_index_L_1', 'dot 2 noi dot 1');
  assert.ok(r.after.totalLengthMm > 0, 'tong do dai > 0');
  const u = undoBoneEdit(r);
  sameSkel(u.skeleton, s, 'undo generate arm ve dung skeleton goc');
  console.log(`  (arm 2 bên: 28 xương, vai L [-0.22,1.42,0], khuỷu L [-0.26,1.14,0], cổ tay L [-0.26,0.88,0])`);
});

check('105 muc 13: Generate Arm chi ben trai — 14 xuong; ngon 1 dot thi 9 xuong/ben', () => {
  const s = fresh();
  const r = generateArm(s, { side: 'L', heightM: 1.7, namePrefix: 'armL' });
  assert.equal(r.after.createdCount, 14);
  assert.deepEqual(r.after.perSide, { L: 14 });
  assert.equal(r.after.created.some((n) => n.includes('_R')), false, 'chi ben trai, khong co xuong moi _R');
  const one = generateArm(s, { side: 'R', segmentsPerFinger: 1, namePrefix: 'armR1' });
  assert.equal(one.after.createdCount, 9, '4 + 5 ngon x 1 dot = 9');
  assert.equal(generateArm(s, { side: 'giua' }).status, 'fail', 'side sai thi fail');
});

// ===========================================================================
// 14. GENERATE LEG
// ===========================================================================
check('105 muc 14: Generate Leg ca 2 ben — 10 xuong (moi ben 5), vi tri hong/goi/co chan dung', () => {
  const s = fresh();
  const r = generateLeg(s, { side: 'both', heightM: 1.7, namePrefix: 'genLeg' });
  assert.equal(r.status, 'pass');
  assert.equal(r.after.createdCount, 10, '2 ben x 5 = 10');
  assert.deepEqual(r.after.perSide, { L: 5, R: 5 }, 'moi ben: hong/goi/co chan/ban chan/ngon = 5');
  assert.equal(r.after.boneCount, 30, '20 + 10 = 30');
  approxVec(r.details.joints.hip_L, [-0.1, 0.901, 0], 1e-9, 'hông L (0.53*1.7)');
  approxVec(r.details.joints.knee_L, [-0.1, 0.476, 0], 1e-9, 'gối L (0.28*1.7)');
  approxVec(r.details.joints.ankle_L, [-0.1, 0.119, 0], 1e-9, 'cổ chân L (0.07*1.7)');
  approx(bone(r.skeleton, 'genLeg_upperLeg_L').lengthM, 0.425, 1e-9, 'upperLeg = 0.53H-0.28H = 0.425 m');
  approx(bone(r.skeleton, 'genLeg_lowerLeg_L').lengthM, 0.357, 1e-9, 'lowerLeg = 0.28H-0.07H = 0.357 m');
  assert.equal(bone(r.skeleton, 'genLeg_toe_L').parent, 'genLeg_foot_L', 'ngon chan gan vao ban chan');
  const u = undoBoneEdit(r);
  sameSkel(u.skeleton, s, 'undo generate leg ve dung skeleton goc');
  console.log(`  (leg 2 bên: 10 xương, hông L [-0.1,0.901,0], gối L [-0.1,0.476,0], cổ chân L [-0.1,0.119,0])`);
});

check('105 muc 14: Generate Leg chi ben phai — 5 xuong, khong co _L moi', () => {
  const s = fresh();
  const r = generateLeg(s, { side: 'R', namePrefix: 'legR' });
  assert.equal(r.after.createdCount, 5);
  assert.equal(r.skeleton.bones.filter((b) => b.name.startsWith('legR')).length, 5);
});

// ===========================================================================
// 15. GENERATE FINGER
// ===========================================================================
check('105 muc 15: Generate Finger — index L 3 dot = 3 xuong, tong 80 mm', () => {
  const s = fresh();
  const r = generateFinger(s, { side: 'L', finger: 'index', segments: 3, namePrefix: 'genFinger' });
  assert.equal(r.status, 'pass');
  assert.equal(r.after.createdCount, 3);
  assert.deepEqual(r.after.created, ['genFinger_index_L_1', 'genFinger_index_L_2', 'genFinger_index_L_3']);
  assert.equal(r.after.totalLengthMm, 80, 'ngon index dai 0.08 m = 80 mm');
  approx(r.details.segmentLengthMm, 26.667, 1e-3, 'moi dot 80/3 = 26.667 mm');
  approxVec(r.after.firstHead, [-0.26, 0.79, 0], 1e-9, 'goc ngon o dau ban tay (co tay + huong x 0.09 m; khong lech z — spread z chi co o generateArm)');
  const u = undoBoneEdit(r);
  sameSkel(u.skeleton, s, 'undo generate finger ve dung skeleton goc');
  assert.equal(generateFinger(s, { side: 'L', finger: 'ngon_cai' }).status, 'fail', 'ngon khong ton tai thi fail');
  assert.equal(generateFinger(s, { side: 'L', finger: 'index', segments: 0 }).status, 'fail', 'segments 0 thi fail');
  console.log(`  (finger index L: 3 đốt, tổng 80 mm, mỗi đốt ${r.details.segmentLengthMm} mm)`);
});

check('105 muc 15: Generate Finger thumb R 2 dot — 2 xuong, tong 50 mm; pinky 4 dot — 65 mm', () => {
  const s = fresh();
  const thumb = generateFinger(s, { side: 'R', finger: 'thumb', segments: 2, namePrefix: 'f2' });
  assert.equal(thumb.after.createdCount, 2);
  assert.equal(thumb.after.totalLengthMm, 50, 'ngon cai dai 0.05 m');
  const pinky = generateFinger(s, { side: 'L', finger: 'pinky', segments: 4, namePrefix: 'f4' });
  assert.equal(pinky.after.createdCount, 4);
  assert.equal(pinky.after.totalLengthMm, 65, 'ngon ut dai 0.065 m');
  assert.equal(FINGER_DEFS_105.length, 5, '5 dinh nghia ngon tay');
});

// ===========================================================================
// UNDO: SAU MOI THAO TAC + SESSION STACK
// ===========================================================================
check('105 undo: undo sau moi thao tac (10 muc edit) ve dung trang thai truoc', () => {
  const s = fresh();
  const ops = [
    disconnectBoneEdit(s, 'spine'),
    parentBoneEdit(s, 'neck', 'spine'),
    unparentBoneEdit(s, 'neck'),
    editBone(s, 'head', { newName: 'skull', head: [0, 1.54, 0], tail: [0, 1.76, 0], rollDeg: 15 }),
    moveBone(s, 'spine', [0, 1.06, 0.01]),
    rotateBone(s, 'lowerArm_L', [0, 0, 30]),
    scaleBone(s, 'lowerArm_L', [1, 1.2, 1]),
    alignBone(rotateBone(s, 'lowerArm_L', [0, 0, 30]).skeleton, 'lowerArm_L', 'parent'),
    rollBoneEdit(s, 'neck', 45),
    orientBone(s, 'upperLeg_L', 'Y'),
  ];
  for (const r of ops) {
    assert.equal(r.status, 'pass', `op ${r.details?.action} phai pass`);
    const u = undoBoneEdit(r);
    assert.equal(u.status, 'pass', `undo ${r.details?.action} phai pass`);
    sameSkel(u.skeleton, r.beforeSkeleton, `undo ${r.details?.action} ve dung beforeSkeleton`);
  }
  assert.equal(undoBoneEdit({}).status, 'fail', 'undo ket qua khong co beforeSkeleton thi fail');
  console.log(`  (undo đúng cả 10 mục edit: disconnect/parent/unparent/edit/move/rotate/scale/align/roll/orient)`);
});

check('105 session: apply 3 op roi undoLastBoneEdit 2 lan ve dung tung trang thai, het stack thi fail', () => {
  const s = fresh();
  const session = createBoneEditSession(s);
  assert.equal(session.undoStack.length, 0);
  applyBoneEdit(session, disconnectBoneEdit(session.skeleton, 'spine'), 'disconnect');
  const afterDisconnect = JSON.parse(JSON.stringify(session.skeleton));
  applyBoneEdit(session, moveBone(session.skeleton, 'spine', [0, 1.06, 0.01]), 'move');
  const afterMove = JSON.parse(JSON.stringify(session.skeleton));
  applyBoneEdit(session, rollBoneEdit(session.skeleton, 'neck', 45), 'roll');
  assert.equal(session.undoStack.length, 3);
  assert.equal(bone(session.skeleton, 'neck').rollDeg, 45);
  const u1 = undoLastBoneEdit(session);
  assert.equal(u1.status, 'pass');
  assert.equal(u1.undone, 'roll');
  assert.equal(u1.remaining, 2);
  assert.deepEqual(session.skeleton, afterMove, 'undo roll ve dung sau-move');
  const u2 = undoLastBoneEdit(session);
  assert.equal(u2.undone, 'move');
  assert.deepEqual(session.skeleton, afterDisconnect, 'undo move ve dung sau-disconnect');
  const u3 = undoLastBoneEdit(session);
  assert.equal(u3.undone, 'disconnect');
  sameSkel(session.skeleton, s, 'undo disconnect ve dung skeleton goc');
  const u4 = undoLastBoneEdit(session);
  assert.equal(u4.status, 'fail', 'het stack thi fail');
  assert.ok(u4.errors[0].includes('không còn thao tác'));
  // Op fail khong day vao stack.
  const session2 = createBoneEditSession(s);
  applyBoneEdit(session2, parentBoneEdit(session2.skeleton, 'hips', 'spine'), 'parent-vong');
  assert.equal(session2.undoStack.length, 0, 'op fail (vong lap) khong vao undo stack');
  console.log(`  (session: 3 op → undo roll → undo move → undo disconnect → hết stack fail)`);
});

// ===========================================================================
// RUN ALL + KHONG MUTATE
// ===========================================================================
check('105 runAllBoneEditGenerate: 15/15 pass, bang du 15 hang, 20 → 68 xuong, tien trinh 100%', () => {
  const r = runAllBoneEditGenerate();
  assert.equal(r.total, 15);
  assert.equal(r.passed, 15, `chi ${r.passed}/15 pass: ${JSON.stringify(r.rows.filter((x) => x.status !== 'pass'))}`);
  assert.equal(r.failed, 0);
  assert.equal(r.summary, '15/15 mục pass');
  assert.equal(r.status, 'pass');
  assert.deepEqual(r.rows.map((x) => x.num), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  assert.deepEqual(r.rows.map((x) => x.id), BONE_EDIT_GENERATE_ITEMS.map((i) => i.id));
  for (const row of r.rows) assert.ok(row.detail.length > 0, `hang ${row.id} phai co detail do duoc`);
  assert.deepEqual(r.progress, { done: 15, total: 15, percent: 100 });
  assert.equal(r.boneCount, 68, '20 mau + 3 chain + 4 spine + 28 arm + 10 leg + 3 finger = 68');
  assert.equal(r.undoStackDepth, 15, '15 muc deu vao undo stack');
  assert.equal(r.failedStep, null);
  // Undo sau run-all: hoan tac muc cuoi (finger) ve 65 xuong.
  const u = undoLastBoneEdit(r.session);
  assert.equal(u.status, 'pass');
  assert.equal(u.undone, 'finger');
  assert.equal(u.skeleton.bones.length, 65, 'undo finger: 68 - 3 = 65');
  console.log(`  (${r.summary}; 20 → 68 xương; undo sau run-all: finger → 65 xương)`);
  for (const row of r.rows) console.log(`    ${String(row.num).padStart(2, '0')}. ${row.name}: ${row.detail}`);
});

check('105 runAll tren skeleton truyen vao: dung skeleton do, khong dung skeleton mau', () => {
  const custom = fresh();
  custom.bones.push({ name: 'extra', parent: null, pos: [1, 1, 1], lengthM: 0.1, rollDeg: 0 });
  const r = runAllBoneEditGenerate(custom);
  assert.equal(r.status, 'pass');
  assert.equal(r.boneCount, 69, '21 + 48 = 69');
  assert.equal(bone(r.skeleton, 'extra').pos[0], 1, 'xuong extra con nguyen sau run-all');
});

check('105 khong mutate: moi op tra skeleton moi, skeleton goc giu nguyen', () => {
  const s = fresh();
  const before = JSON.stringify(s);
  disconnectBoneEdit(s, 'spine');
  parentBoneEdit(s, 'neck', 'spine');
  unparentBoneEdit(s, 'neck');
  editBone(s, 'head', { newName: 'skull', head: [0, 1.54, 0], tail: [0, 1.76, 0], rollDeg: 15 });
  moveBone(s, 'spine', [0, 1.06, 0.01]);
  rotateBone(s, 'lowerArm_L', [0, 0, 30]);
  scaleBone(s, 'lowerArm_L', [1, 1.2, 1]);
  alignBone(s, 'lowerArm_L', 'axis', { axis: 'X' });
  rollBoneEdit(s, 'neck', 45);
  orientBone(s, 'upperLeg_L', 'Y');
  generateChain(s, { namePrefix: 'c', count: 2, segmentLengthMm: 50 });
  generateSpine(s, { segments: 2, hipPos: [0, 0.95, 0], neckPos: [0, 1.45, 0] });
  generateArm(s, { side: 'L' });
  generateLeg(s, { side: 'L' });
  generateFinger(s, { side: 'L', finger: 'index', segments: 2 });
  assert.equal(JSON.stringify(s), before, 'skeleton goc khong doi sau 15 op');
  const s2 = fresh();
  const before2 = JSON.stringify(s2);
  runAllBoneEditGenerate(s2);
  assert.equal(JSON.stringify(s2), before2, 'runAll khong mutate skeleton truyen vao');
});

// ===========================================================================
console.log('');
console.log(`TEST 105-bone-edit-generate: ${pass} passed, ${fail} failed (total ${pass + fail})`);
if (fail > 0) {
  console.log('FAILURES:');
  for (const name of failures) console.log(`  - ${name}`);
  process.exit(1);
}
