// tests/test-101-control-rig.mjs — RIGA 2.4 CUA SO CONTROL RIG 11.1 (module 101)
// Node-only, khong browser, khong three that. Chay: node tests/test-101-control-rig.mjs
// Exit 1 khi co FAIL. Do that (mm/do/m), khong chi "ton tai":
//   global doi toan than dung so; master doi ca nhan vat + ground + trajectory;
//   root + foot lock giu chan truot ~0 mm, tat lock truot 100 mm; character doi
//   huong dung do; ground nang/ha chan-dat giu 30 mm (qua tam voi thi bao);
//   world doi ca canh; COM dich + nghieng dung + canh bao mat thang bang;
//   trajectory theo duong lech < 1 mm; orientation xoay dung goc, vi tri ~0;
//   scale doi chieu cao dung ti le; 5 mo rong doi dung bo phan; preset
//   save/load round-trip khop; reset ve dung mac dinh.
import assert from 'node:assert/strict';

import { PROFILE as HUMAN } from '../js/riga2/03-profiles-human.js';
import {
  WINDOW_SPEC_101, GLOBAL_CONTROLLERS, EXTENDED_CONTROLLERS, ALL_CONTROLLER_IDS,
  createControlRig, getController, listControllers,
  buildDeformPose, measureControlRig, layerView, describeControlVsDeform,
  solveLeg2BoneRx, supportBaseFromFeet, checkBalance, groundWorldPositionY,
  applyGlobal, applyMaster, applyRoot, applyCharacter,
  setGround, moveGroundBy, applyWorld, moveCenterOfMass,
  setTrajectoryPoints, getTrajectoryPoints, trajectoryWorldPoints,
  sampleTrajectoryAt, measureTrajectoryDeviation, moveCharacterAlongTrajectory,
  applyOrientation, applyScale, applyHip, applyChest, applyHead,
  addProp, removeProp, propWorldPosition, moveProp,
  setCamera, computeCamera,
  selectController, getSelectedController, getSelectedControllers,
  selectAllGlobalControllers, selectAllControllers, clearSelection,
  createControlRigPreset, serializeControlRigPreset, parseControlRigPreset,
  applyControlRigPreset, controlRigPresetRoundTrip,
  resetController, resetAllControllers,
} from '../js/riga2/101-control-rig.js';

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

const fresh = () => createControlRig(HUMAN);
const PATH = [[0, 0, 0], [0, 0, 4], [2, 0, 4]];

// ===========================================================================
// CUA SO + REST
// ===========================================================================
check('101 cua so: 10 global + 5 mo rong + 15 id, tab RIGA 2.3, 2 lop', () => {
  assert.equal(GLOBAL_CONTROLLERS.length, 10);
  assert.equal(EXTENDED_CONTROLLERS.length, 5);
  assert.equal(ALL_CONTROLLER_IDS.length, 15);
  assert.equal(WINDOW_SPEC_101.id, 'control-rig');
  assert.equal(WINDOW_SPEC_101.tab, 'RIGA 2.3');
  assert.deepEqual(WINDOW_SPEC_101.layers, [
    'control (control rig — animator cầm)',
    'deform (deform skeleton — đi theo sau qua drive)',
  ]);
  const s = fresh();
  assert.equal(listControllers(s).length, 15);
  assert.equal(listControllers(s, { kind: 'global' }).length, 10);
  assert.equal(listControllers(s, { kind: 'extension' }).length, 5);
  assert.equal(getController(s, 'root').name, 'Root Control');
  assert.equal(getController(s, 'khong-co'), null);
  console.log(`  (10 global: ${GLOBAL_CONTROLLERS.map((c) => c.id).join(', ')})`);
  console.log(`  (5 mo rong: ${EXTENDED_CONTROLLERS.map((c) => c.id).join(', ')})`);
});

check('101 rest: cao 1.8 m, hips [0,0.92,0], chan-dat 30 mm, toe-dat 20 mm, thang bang (margin 8.182 mm)', () => {
  const s = fresh();
  const m = measureControlRig(s, HUMAN);
  approx(m.heightM, 1.8, 0.001, 'chieu cao rest');
  approxVec(m.hipsPos, [0, 0.92, 0], 0.001, 'hips rest');
  approxVec(m.footPos.leg_L, [-0.11, 0.03, 0.05], 0.001, 'chan L rest');
  approx(m.footGroundDistanceMm.leg_L, 30, 0.001, 'foot-ground L');
  approx(m.footGroundDistanceMm.leg_R, 30, 0.001, 'foot-ground R');
  approx(m.toeGroundDistanceMm.leg_L, 20, 0.001, 'toe-ground L');
  approx(m.headingDeg, 0, 0.001, 'heading rest');
  assert.equal(m.balance.inside, true);
  approx(m.balance.marginMm, 8.182, 0.01, 'margin rest (got gan he gót)');
  assert.equal(m.balance.warnings.length, 0);
  approxVec(m.comPos, [0, 1.013997, 0.008182], 0.001, 'COM rest');
  console.log(`  (rest: cao ${m.heightM} m, COM [${m.comPos.join(', ')}], margin ${m.balance.marginMm} mm)`);
});

check('101 IK 2-bone truc tiep: thang xuong toi duoc, clamp 0; target [5,5,5] khong toi duoc', () => {
  // Hip joint local [-0.11,-0.05,0], foot target local [-0.11,-0.89,0.05]
  // (= chan thang xuong, foot joint y 0.03 world).
  const ok = solveLeg2BoneRx(0.42, Math.hypot(0.42, 0.05), [-0.11, -0.05, 0], [-0.11, -0.89, 0.05]);
  assert.equal(ok.reachable, true);
  assert.equal(ok.clampedMm, 0);
  assert.equal(ok.lateralResidualMm, 0);
  // Kiem bang FK that: pose tu solver dat chan dung plant (< 0.01 mm).
  const s = fresh();
  const built = buildDeformPose(s, HUMAN);
  approxVec(built.measurements.footPos.leg_L, [-0.11, 0.03, 0.05], 0.00001, 'chan L dung plant');
  approxVec(built.measurements.footPos.leg_R, [0.11, 0.03, 0.05], 0.00001, 'chan R dung plant');
  const far = solveLeg2BoneRx(0.42, Math.hypot(0.42, 0.05), [-0.11, -0.05, 0], [5, 5, 5]);
  assert.equal(far.reachable, false);
  assert.ok(far.clampedMm > 6000, `clamped ${far.clampedMm} mm`);
  console.log(`  (solver rest: upperRx ${ok.upperRx} do, lowerRx ${ok.lowerRx} do — goi hoi gap vi foot lech +0.05 m ve truoc; chan van dung plant < 0.01 mm)`);
});

// ===========================================================================
// 1. GLOBAL
// ===========================================================================
check('101 global: dich [0.5,0,0.3] -> hips/head/chan doi dung 583.095 mm', () => {
  const s = fresh();
  const r = applyGlobal(s, HUMAN, { position: [0.5, 0, 0.3] });
  approx(r.hipsMovedMm, 583.095, 0.01, 'hips doi');
  approx(r.movedMm, 583.095, 0.01, 'xuong doi nhieu nhat');
  approxVec(r.after.measure.hipsPos, [0.5, 0.92, 0.3], 0.001, 'hips sau');
  approxVec(r.after.measure.headPos, [0.5, 1.56, 0.3], 0.001, 'head sau');
  approxVec(r.after.measure.footPos.leg_L, [0.39, 0.03, 0.35], 0.001, 'chan L sau');
  approx(r.after.measure.heightM, 1.8, 0.001, 'cao khong doi');
  // Input khong bi mutate.
  approxVec(getController(s, 'global').position, [0, 0, 0], 0, 'state goc khong doi');
  console.log(`  (global +[0.5,0,0.3]: toan than doi ${r.movedMm} mm)`);
});

check('101 global: xoay yaw 90 do -> heading 90, hips dung yen (tren truc)', () => {
  const s = fresh();
  const r = applyGlobal(s, HUMAN, { rotationDeg: [0, 90, 0] });
  approx(r.after.measure.headingDeg, 90, 0.01, 'heading 90');
  approx(r.hipsMovedMm, 0, 0.001, 'hips khong doi vi tri');
  approxVec(r.after.measure.footPos.leg_L, [0.05, 0.03, 0.11], 0.01, 'chan L xoay quanh goc');
});

// ===========================================================================
// 2. MASTER
// ===========================================================================
check('101 master: dich [1,0.2,0] -> nhan vat + ground + trajectory doi cung 1019.804 mm', () => {
  const s0 = fresh();
  const t = setTrajectoryPoints(s0, PATH);
  const r = applyMaster(t.state, HUMAN, { position: [1, 0.2, 0] });
  approx(r.hipsMovedMm, 1019.804, 0.01, 'hips doi');
  approx(r.groundWorldYBefore, 0, 0.001, 'ground truoc');
  approx(r.groundWorldYAfter, 0.2, 0.001, 'ground sau');
  approx(r.groundMovedMm, 200, 0.001, 'ground doi 200 mm');
  approx(r.trajectoryMovedMm, 1019.804, 0.01, 'duong doi');
  approxVec(r.trajectoryAfter[0], [1, 0.2, 0], 0.001, 'diem duong dau sau');
  // Chan van tren dat (plant o he master, doi theo master).
  approx(r.after.measure.footGroundDistanceMm.leg_L, 30, 0.5, 'chan-dat sau master');
  approxVec(r.after.measure.footPos.leg_L, [0.89, 0.23, 0.05], 0.001, 'chan L doi theo master');
  console.log(`  (master +[1,0.2,0]: nhan vat ${r.hipsMovedMm} mm, ground +200 mm, duong ${r.trajectoryMovedMm} mm)`);
});

// ===========================================================================
// 3. ROOT (+ FOOT LOCK)
// ===========================================================================
check('101 root + foot lock BAT: root xuong 0.05 + toi 0.1 -> chan truot 0 mm, than tren doi 111.803 mm', () => {
  const s = fresh();
  const r = applyRoot(s, HUMAN, { position: [0, -0.05, 0.1] });
  assert.equal(r.footLock.leg_L, true);
  assert.equal(r.footLock.leg_R, true);
  approx(r.footSlideMm.leg_L, 0, 0.001, 'chan L khong truot');
  approx(r.footSlideMm.leg_R, 0, 0.001, 'chan R khong truot');
  approx(r.hipsMovedMm, 111.803, 0.01, 'hips doi');
  approx(r.upperBodyMovedMm.chest, 111.803, 0.01, 'nguc doi theo');
  approx(r.upperBodyMovedMm.head, 111.803, 0.01, 'dau doi theo');
  assert.equal(r.after.measure.legInfo.leg_L.reachable, true);
  assert.equal(r.after.measure.legInfo.leg_L.clampedMm, 0);
  console.log(`  (root lock: truot ${r.footSlideMm.leg_L} mm, goi gap upper ${r.after.measure.legInfo.leg_L.upperRx} do / lower ${r.after.measure.legInfo.leg_L.lowerRx} do)`);
});

check('101 root + foot lock TAT: cung root move -> chan truot 100 mm', () => {
  const s = createControlRig(HUMAN, { footLockL: false, footLockR: false });
  const r = applyRoot(s, HUMAN, { position: [0, -0.05, 0.1] });
  assert.equal(r.footLock.leg_L, false);
  approx(r.footSlideMm.leg_L, 100, 0.001, 'chan L truot 100 mm');
  approx(r.footSlideMm.leg_R, 100, 0.001, 'chan R truot 100 mm');
  approx(r.after.measure.footPos.leg_L[2], 0.15, 0.001, 'chan L z +0.1');
  console.log(`  (root khong lock: truot ${r.footSlideMm.leg_L} mm — bang do doi root)`);
});

// ===========================================================================
// 4. CHARACTER
// ===========================================================================
check('101 character: xoay heading 45 do -> huong 45, hips dung yen, ground khong doi', () => {
  const s = fresh();
  const r = applyCharacter(s, HUMAN, { rotationDeg: [0, 45, 0] });
  approx(r.headingDegBefore, 0, 0.001, 'huong truoc');
  approx(r.headingDegAfter, 45, 0.01, 'huong sau');
  approx(r.headingDeltaDeg, 45, 0.01, 'delta huong');
  approx(r.hipsMovedMm, 0, 0.001, 'hips dung yen');
  assert.equal(r.groundWorldYBefore, r.groundWorldYAfter, 'ground khong doi');
  // Plant o he character nen xoay theo heading: Ry(45°)*[-0.11,0.03,0.05].
  approxVec(r.after.measure.footPos.leg_L, [-0.042, 0.03, 0.113], 0.01, 'chan L xoay theo heading');
  approx(r.after.measure.footGroundDistanceMm.leg_L, 30, 0.5, 'chan van tren dat');
});

// ===========================================================================
// 5. GROUND
// ===========================================================================
check('101 ground: nang +0.1 m -> chan-dat van 30 mm, hips dung yen, toi duoc', () => {
  const s = fresh();
  const r = setGround(s, HUMAN, 0.1);
  approx(r.groundDeltaMm, 100, 0.001, 'dat nang 100 mm');
  approx(r.footGroundDistanceMm.leg_L, 30, 0.5, 'chan-dat L sau nang');
  approx(r.footGroundDistanceMm.leg_R, 30, 0.5, 'chan-dat R sau nang');
  approx(r.toeGroundDistanceMm.leg_L, 20, 0.5, 'toe-dat sau nang');
  approx(r.hipsMovedMm, 0, 0.001, 'hips dung yen');
  assert.equal(r.reachable, true);
  console.log(`  (ground +100 mm: chan-dat ${r.footGroundDistanceMm.leg_L} mm, goi gap them de voi)`);
});

check('101 ground: moveGroundBy +0.2 m -> chan-dat van 30 mm; ha -0.05 m -> vuot tam voi, gap 78.366 mm', () => {
  const s = fresh();
  const r = moveGroundBy(s, HUMAN, 0.2);
  approx(r.footGroundDistanceMm.leg_L, 30, 0.5, 'chan-dat sau nang 200 mm');
  assert.equal(r.reachable, true);
  const low = setGround(s, HUMAN, -0.05);
  assert.equal(low.reachable, false, 'ha 50 mm vuot tam voi chan (hip 0.87 m, chan dai 0.843 m)');
  approx(low.footGroundDistanceMm.leg_L, 78.366, 0.01, 'gap chan-dat khi khong voi toi');
  assert.ok(low.legInfo.leg_L.clampedMm > 0, 'co clampedMm');
  console.log(`  (ground -50 mm: khong toi duoc, gap ${low.footGroundDistanceMm.leg_L} mm — gioi han that cua profile)`);
});

// ===========================================================================
// 6. WORLD
// ===========================================================================
check('101 world: dich [2,0,-1] -> ca canh doi 2236.068 mm, ground Y khong doi', () => {
  const s0 = fresh();
  const t = setTrajectoryPoints(s0, PATH);
  const r = applyWorld(t.state, HUMAN, { position: [2, 0, -1] });
  approx(r.hipsMovedMm, 2236.068, 0.01, 'hips doi');
  approx(r.groundWorldYBefore, 0, 0.001, 'ground truoc');
  approx(r.groundWorldYAfter, 0, 0.001, 'ground sau (dich ngang)');
  approx(r.trajectoryMovedMm, 2236.068, 0.01, 'duong doi theo world');
  approxVec(r.trajectoryAfter[0], [2, 0, -1], 0.001, 'diem duong dau sau');
  approx(r.after.measure.footGroundDistanceMm.leg_L, 30, 0.5, 'chan van tren dat');
  console.log(`  (world +[2,0,-1]: ca canh doi ${r.hipsMovedMm} mm)`);
});

// ===========================================================================
// 7. CENTER OF MASS
// ===========================================================================
check('101 COM: dich [0.3,0,0] -> COM dich ngang 30.13 mm, nghieng -26.565 do, van thang bang', () => {
  const s = fresh();
  const r = moveCenterOfMass(s, HUMAN, [0.3, 0, 0]);
  approx(r.comMovedHorizontalMm, 30.13, 0.01, 'COM dich ngang');
  approx(r.leanDeg.side, -26.565, 0.01, 'goc nghieng ngang');
  approx(r.leanDeg.forward, 0, 0.01, 'khong nghieng truoc');
  assert.equal(r.balance.inside, true);
  assert.equal(r.warnings.length, 0);
  approxVec(r.comAfter, [0.03013, 1.008878, 0.008182], 0.001, 'COM sau');
  console.log(`  (COM +0.3 x: dich ${r.comMovedHorizontalMm} mm, nghieng ${r.leanDeg.side} do, margin ${r.balance.marginMm} mm)`);
});

check('101 COM: dich [0,0,-0.3] (nghieng lui) -> mat thang bang, canh bao ro so mm', () => {
  const s = fresh();
  const r = moveCenterOfMass(s, HUMAN, [0, 0, -0.3]);
  approx(r.leanDeg.forward, -26.565, 0.01, 'nghieng lui -26.565 do');
  assert.equal(r.balance.inside, false, 'COM ra khoi de chan');
  assert.ok(r.balance.marginMm < 0, `margin am ${r.balance.marginMm}`);
  approx(r.balance.marginMm, -21.947, 0.01, 'thieu 21.947 mm');
  assert.equal(r.warnings.length, 1);
  assert.ok(r.warnings[0].includes('mất thăng bằng'), `canh bao: ${r.warnings[0]}`);
  console.log(`  (COM lui 0.3: ${r.warnings[0]})`);
});

check('101 COM: dich [0,0,0.3] (nghieng toi) -> van thang bang, margin 38.312 mm', () => {
  const s = fresh();
  const r = moveCenterOfMass(s, HUMAN, [0, 0, 0.3]);
  assert.equal(r.balance.inside, true);
  approx(r.balance.marginMm, 38.312, 0.01, 'margin');
});

// ===========================================================================
// 8. TRAJECTORY
// ===========================================================================
check('101 trajectory: duong 6 m; sample t=2 -> [0,0,2] heading 0; t=5 -> [1,0,4] heading 90', () => {
  const s0 = fresh();
  const t = setTrajectoryPoints(s0, PATH);
  approx(t.totalLengthM, 6, 0.001, 'tong dai 6 m');
  const a = sampleTrajectoryAt(t.state, 2);
  approxVec(a.position, [0, 0, 2], 0.001, 't=2 vi tri');
  approx(a.headingDeg, 0, 0.001, 't=2 heading');
  assert.equal(a.segmentIndex, 0);
  const b = sampleTrajectoryAt(t.state, 5);
  approxVec(b.position, [1, 0, 4], 0.001, 't=5 vi tri');
  approx(b.headingDeg, 90, 0.001, 't=5 heading');
  assert.equal(b.segmentIndex, 1);
  const pts = getTrajectoryPoints(t.state);
  assert.equal(pts.sampledPoints.length, 41, '20 mau/doan x 2 doan + 1 diem dong');
  assert.equal(pts.worldPoints.length, 3);
  console.log(`  (duong ${t.totalLengthM} m: t=2 [0,0,2] heading 0; t=5 [1,0,4] heading 90)`);
});

check('101 trajectory: dat nhan vat len duong t=2 -> lech < 1 mm, heading 0; diem lech 0.5 m do duoc 500 mm', () => {
  const s0 = fresh();
  const t = setTrajectoryPoints(s0, PATH);
  const r = moveCharacterAlongTrajectory(t.state, HUMAN, 2);
  assert.ok(r.deviationMm < 1, `lech ${r.deviationMm} mm phai < 1 mm`);
  approx(r.headingDeg, 0, 0.01, 'heading theo tiep tuyen');
  approxVec(r.after.measure.hipsPos, [0, 0.92, 2], 0.001, 'hips tren duong');
  const dev = measureTrajectoryDeviation(t.state, [0.5, 0, 2]);
  approx(dev.deviationMm, 500, 0.001, 'diem lech 0.5 m');
  assert.equal(dev.segmentIndex, 0);
  console.log(`  (nhan vat tren duong: lech ${r.deviationMm} mm; diem [0.5,0,2] lech ${dev.deviationMm} mm)`);
});

check('101 trajectory: chua co duong -> sample/move throw; < 2 diem throw', () => {
  const s = fresh();
  assert.throws(() => sampleTrajectoryAt(s, 1), /chưa có đường đi/);
  assert.throws(() => moveCharacterAlongTrajectory(s, HUMAN, 1), /chưa có đường đi/);
  assert.throws(() => setTrajectoryPoints(s, [[0, 0, 0]]), /ít nhất 2 điểm/);
  assert.throws(() => setTrajectoryPoints(s, [[0, 0, 0], [1, 1]]), /\[x,y,z\]/);
});

// ===========================================================================
// 9. ORIENTATION
// ===========================================================================
check('101 orientation: xoay 30 do -> huong 30, vi tri doi 0 mm', () => {
  const s = fresh();
  const r = applyOrientation(s, HUMAN, 30);
  approx(r.headingDegBefore, 0, 0.001, 'huong truoc');
  approx(r.headingDegAfter, 30, 0.01, 'huong sau');
  approx(r.headingDeltaDeg, 30, 0.01, 'delta');
  approx(r.positionMovedMm, 0, 0.001, 'vi tri khong doi');
  approxVec(r.after.measure.hipsPos, [0, 0.92, 0], 0.001, 'hips dung yen');
  console.log(`  (orientation 30 do: vi tri doi ${r.positionMovedMm} mm)`);
});

// ===========================================================================
// 10. SCALE
// ===========================================================================
check('101 scale: x1.5 -> cao 2.7 m ti le 1.5; x0.5 -> cao 0.9 m', () => {
  const s = fresh();
  const r = applyScale(s, HUMAN, 1.5);
  approx(r.heightBeforeM, 1.8, 0.001, 'cao truoc');
  approx(r.heightAfterM, 2.7, 0.001, 'cao sau');
  approx(r.ratio, 1.5, 0.001, 'ti le');
  approx(r.after.measure.scaleFactor, 1.5, 0.001, 'scaleFactor');
  approxVec(r.after.measure.hipsPos, [0, 1.38, 0], 0.001, 'hips cao theo ti le');
  const half = applyScale(s, HUMAN, 0.5);
  approx(half.heightAfterM, 0.9, 0.001, 'cao x0.5');
  assert.throws(() => applyScale(s, HUMAN, 0), /phải > 0/);
  assert.throws(() => applyScale(s, HUMAN, -1), /phải > 0/);
  console.log(`  (scale x1.5: 1.8 m -> ${r.heightAfterM} m; x0.5: -> ${half.heightAfterM} m)`);
});

// ===========================================================================
// MO RONG: HIP / CHEST / HEAD
// ===========================================================================
check('101 mo rong hip: dich [0,-0.03,0.05] -> hong doi 58.31 mm, chan truot 0 mm', () => {
  const s = fresh();
  const r = applyHip(s, HUMAN, { position: [0, -0.03, 0.05] });
  approx(r.hipsMovedMm, 58.31, 0.01, 'hong doi');
  approx(r.footSlideMm.leg_L, 0, 0.001, 'chan L khong truot');
  approx(r.footSlideMm.leg_R, 0, 0.001, 'chan R khong truot');
  approx(r.hipsRotDeltaDeg, 0, 0.001, 'khong xoay');
  const rot = applyHip(s, HUMAN, { rotationDeg: [0, 0, 10] });
  approx(rot.hipsRotDeltaDeg, 10, 0.01, 'hong xoay 10 do');
});

check('101 mo rong chest: xoay [20,0,0] -> controller 20 do, nguc world 28 do (spine nhan 40%), dau doi 159.572 mm, hong dung yen', () => {
  const s = fresh();
  const r = applyChest(s, HUMAN, { rotationDeg: [20, 0, 0] });
  approxVec(getController(r.state, 'chest').rotationDeg, [20, 0, 0], 0.001, 'controller chest 20 do');
  approx(r.chestRotDeltaDeg, 28, 0.01, 'nguc world 28 do (20 + spine 8)');
  approx(r.headMovedMm, 159.572, 0.01, 'dau doi theo');
  approx(r.hipsMovedMm, 0, 0.001, 'hong dung yen');
});

check('101 mo rong head: xoay [0,0,30] -> dau world 45 do (neck 15 + head 30)', () => {
  const s = fresh();
  const r = applyHead(s, HUMAN, { rotationDeg: [0, 0, 30] });
  approx(r.headRotDeltaDeg, 45, 0.01, 'dau world 45 do');
  approx(r.headMovedMm, 28.716, 0.01, 'khop dau dich (neck xoay)');
});

// ===========================================================================
// MO RONG: PROP / CAMERA
// ===========================================================================
check('101 mo rong prop: kiem bam tay L; nhan vat dich +1 x -> kiem dich +1 x; moveProp doi dung so', () => {
  const s0 = fresh();
  const added = addProp(s0, { id: 'sword', name: 'Kiếm', follow: 'hand_L', offset: [0, -0.1, 0] });
  const p0 = propWorldPosition(added.state, HUMAN, 'sword');
  approxVec(p0.position, [-0.99, 1.31, 0], 0.001, 'kiem o tay L');
  const moved = applyGlobal(added.state, HUMAN, { position: [1, 0, 0] });
  const p1 = propWorldPosition(moved.state, HUMAN, 'sword');
  approxVec(p1.position, [0.01, 1.31, 0], 0.001, 'kiem doi theo nhan vat');
  const mp = moveProp(moved.state, HUMAN, 'sword', { offset: [0, -0.2, 0] });
  approx(mp.movedMm, 100, 0.001, 'doi offset 0.1 m = 100 mm');
  const removed = removeProp(mp.state, 'sword');
  assert.equal(removed.removed.id, 'sword');
  assert.throws(() => propWorldPosition(removed.state, HUMAN, 'sword'), /không có prop/);
  assert.throws(() => addProp(added.state, { id: 'sword', name: 'X', follow: 'character' }), /đã có prop/);
  console.log(`  (prop kiem: [${p0.position.join(', ')}] -> [${p1.position.join(', ')}] theo nhan vat)`);
});

check('101 mo rong prop: prop bam character dich theo global; prop bam xuong khong co throw', () => {
  const s0 = fresh();
  const added = addProp(s0, { id: 'shield', name: 'Khiên', follow: 'character', offset: [0, 1, 0] });
  const p0 = propWorldPosition(added.state, HUMAN, 'shield');
  approxVec(p0.position, [0, 1, 0], 0.001, 'khien o goc nhan vat');
  const moved = applyGlobal(added.state, HUMAN, { position: [0.5, 0, 0.5] });
  const p1 = propWorldPosition(moved.state, HUMAN, 'shield');
  approxVec(p1.position, [0.5, 1, 0.5], 0.001, 'khien doi theo');
  // addProp khong kiem tra xuong luc them; loi chi no khi tinh vi tri world.
  const bad = addProp(s0, { id: 'bad', name: 'Bad', follow: 'khong-co-xuong', offset: [0, 0, 0] });
  assert.throws(() => propWorldPosition(bad.state, HUMAN, 'bad'), /không phải tên xương/);
});

check('101 mo rong camera: mac dinh [0,1.32,-2.5] nhin head, cach 2.511 m; nhan vat dich +1 x -> camera dich +1 x', () => {
  const s = fresh();
  const c0 = computeCamera(s, HUMAN);
  approxVec(c0.position, [0, 1.32, -2.5], 0.001, 'camera mac dinh');
  approxVec(c0.lookAtPos, [0, 1.56, 0], 0.001, 'nhin head');
  approx(c0.distanceM, 2.511, 0.01, 'khoang cach');
  approx(c0.yawDeg, 0, 0.01, 'yaw 0');
  approx(c0.pitchDeg, 5.484, 0.01, 'pitch');
  assert.equal(c0.fovDeg, 50);
  const moved = applyGlobal(s, HUMAN, { position: [1, 0, 0] });
  const c1 = computeCamera(moved.state, HUMAN);
  approxVec(c1.position, [1, 1.32, -2.5], 0.001, 'camera doi theo nhan vat');
  approx(c1.distanceM, 2.511, 0.01, 'khoang cach khong doi');
  const set = setCamera(s, { offset: [0, 0.5, -3], fovDeg: 60 });
  const c2 = computeCamera(set.state, HUMAN);
  approxVec(c2.position, [0, 1.42, -3], 0.001, 'camera sau khi doi offset');
  assert.equal(c2.fovDeg, 60);
  assert.throws(() => setCamera(s, { fovDeg: 200 }), /fovDeg/);
  console.log(`  (camera: [${c0.position.join(', ')}] -> [${c1.position.join(', ')}], cach ${c0.distanceM} m)`);
});

// ===========================================================================
// CHON / PRESET / RESET
// ===========================================================================
check('101 chon: select 1, getSelected, chon het 10 global, chon het 15, xoa chon', () => {
  const s = fresh();
  assert.equal(getSelectedController(s), null);
  const one = selectController(s, 'root');
  assert.equal(one.ok, true);
  assert.deepEqual(one.selected, ['root']);
  assert.equal(getSelectedController(one.state).id, 'root');
  assert.equal(getSelectedControllers(one.state).length, 1);
  const bad = selectController(s, 'khong-co');
  assert.equal(bad.ok, false);
  assert.ok(bad.reason.includes('không có controller'));
  const all10 = selectAllGlobalControllers(s);
  assert.equal(all10.selected.length, 10);
  assert.deepEqual(all10.selected, GLOBAL_CONTROLLERS.map((c) => c.id));
  const all15 = selectAllControllers(s);
  assert.equal(all15.selected.length, 15);
  const cleared = clearSelection(all15.state);
  assert.deepEqual(cleared.selected, []);
  assert.equal(getSelectedController(cleared.state), null);
  console.log(`  (chon het global: ${all10.selected.length}; chon het: ${all15.selected.length})`);
});

check('101 preset: save -> serialize -> parse -> apply len rig moi -> hips/cao/ground khop 100%', () => {
  let s = fresh();
  s = applyGlobal(s, HUMAN, { position: [0.5, 0, 0.3] }).state;
  s = applyScale(s, HUMAN, 1.25).state;
  s = setGround(s, HUMAN, 0.1).state;
  s = setTrajectoryPoints(s, PATH).state;
  s = addProp(s, { id: 'sword', name: 'Kiếm', follow: 'hand_L', offset: [0, -0.1, 0] }).state;
  const preset = createControlRigPreset(s, 'Battle Pose');
  assert.equal(preset.kind, 'control-rig-preset');
  assert.equal(preset.version, 1);
  const rt = controlRigPresetRoundTrip(preset);
  assert.equal(rt.ok, true);
  assert.equal(rt.equal, true);
  const json = serializeControlRigPreset(preset);
  const back = parseControlRigPreset(json);
  assert.deepEqual(back, preset);
  const applied = applyControlRigPreset(fresh(), back);
  assert.equal(applied.profileMismatch, false);
  const mOrig = measureControlRig(s, HUMAN);
  const mNew = measureControlRig(applied.state, HUMAN);
  approxVec(mNew.hipsPos, mOrig.hipsPos, 0.001, 'hips khop sau load');
  approx(mNew.heightM, mOrig.heightM, 0.001, 'cao khop sau load');
  approx(mNew.groundWorldY, mOrig.groundWorldY, 0.001, 'ground khop sau load');
  assert.deepEqual(applied.state.trajectory.points, PATH);
  assert.equal(applied.state.props.length, 1);
  assert.equal(applied.state.props[0].id, 'sword');
  console.log(`  (preset '${preset.name}': round-trip ok=${rt.ok}, JSON ${rt.jsonLength} B, hips [${mNew.hipsPos.join(', ')}])`);
});

check('101 preset: JSON hong / thieu controller / kind sai -> throw', () => {
  assert.throws(() => parseControlRigPreset('{khong phai json'), /JSON không hợp lệ/);
  assert.throws(() => parseControlRigPreset('{"kind":"khac","version":1}'), /control-rig-preset/);
  const p = createControlRigPreset(fresh(), 'X');
  const broken = JSON.parse(JSON.stringify(p));
  delete broken.controllers.root;
  assert.throws(() => parseControlRigPreset(broken), /thiếu controller 'root'/);
  assert.throws(() => serializeControlRigPreset({ name: 'X' }), /không hợp lệ/);
});

check('101 reset: reset 1 controller ve mac dinh; reset het ve rest (cao 1.8, ground 0, chon rong)', () => {
  let s = fresh();
  s = applyGlobal(s, HUMAN, { position: [0.5, 0, 0.3] }).state;
  s = applyScale(s, HUMAN, 1.5).state;
  s = setGround(s, HUMAN, 0.1).state;
  s = selectAllGlobalControllers(s).state;
  const one = resetController(s, 'global');
  approxVec(one.after.position, [0, 0, 0], 0, 'global ve [0,0,0]');
  approxVec(one.before.position, [0.5, 0, 0.3], 0, 'before ghi dung');
  approx(measureControlRig(one.state, HUMAN).heightM, 2.6, 0.001, 'scale van 1.5 (chi reset global); 2.6 = 2.7 - ground 0.1');
  const all = resetAllControllers(s);
  assert.deepEqual(all.reset, ALL_CONTROLLER_IDS);
  const m = measureControlRig(all.state, HUMAN);
  approx(m.heightM, 1.8, 0.001, 'cao ve 1.8');
  approx(m.groundWorldY, 0, 0.001, 'ground ve 0');
  approxVec(m.hipsPos, [0, 0.92, 0], 0.001, 'hips ve rest');
  assert.deepEqual(all.state.selection, []);
  assert.equal(all.state.trajectory.points.length, 0);
  assert.throws(() => resetController(s, 'khong-co'), /không có controller/);
  console.log(`  (reset het: cao ${m.heightM} m, ground ${m.groundWorldY}, chon ${all.state.selection.length})`);
});

// ===========================================================================
// 2 LOP CONTROL VS DEFORM
// ===========================================================================
check('101 2 lop: control 15 controller; deform 21 xuong + pose + measure; mo ta neu ro khong trung', () => {
  const s = fresh();
  const c = layerView(s, HUMAN, 'control');
  assert.equal(c.layer, 'control');
  assert.equal(c.controllers.length, 15);
  assert.equal(c.controllers.find((x) => x.id === 'global').selected, false);
  const d = layerView(s, HUMAN, 'deform');
  assert.equal(d.layer, 'deform');
  assert.equal(Object.keys(d.boneWorldPositions).length, 21);
  assert.equal(d.measurements.heightM, 1.8);
  assert.ok(d.pose.hips && d.pose.chest);
  const desc = describeControlVsDeform(s, HUMAN);
  assert.equal(desc.controlRig.controllers, 15);
  assert.equal(desc.deformSkeleton.bones, 21);
  assert.ok(desc.note.includes('KHÔNG nhất thiết trùng'), `note: ${desc.note}`);
  assert.throws(() => layerView(s, HUMAN, 'khac'), /'control' hoặc 'deform'/);
  console.log(`  (control: ${desc.controlRig.controllers} controller; deform: ${desc.deformSkeleton.bones} xuong; drive: ${desc.drive.slice(0, 60)}...)`);
});

check('101 khong mutate: moi op tra state moi, state goc giu nguyen', () => {
  const s = fresh();
  const before = JSON.stringify(s);
  applyGlobal(s, HUMAN, { position: [1, 2, 3] });
  applyRoot(s, HUMAN, { position: [0, -0.05, 0.1] });
  setGround(s, HUMAN, 0.1);
  moveCenterOfMass(s, HUMAN, [0.3, 0, 0]);
  applyScale(s, HUMAN, 2);
  assert.equal(JSON.stringify(s), before, 'state goc khong doi sau 5 op');
});

// ===========================================================================
console.log('');
console.log(`TEST 101-control-rig: ${pass} passed, ${fail} failed (total ${pass + fail})`);
if (fail > 0) {
  console.log('FAILURES:');
  for (const name of failures) console.log(`  - ${name}`);
  process.exit(1);
}
