// tests/test-100-controller-settings.mjs — RIGA 2.4 CUA SO CONTROLLER SETTINGS
// Node-only, khong browser, khong three that. Chay: node tests/test-100-controller-settings.mjs
// Exit 1 khi co FAIL. Do that: khoa roi thu doi giu nguyen gia tri + bao "da khoa",
// khoa tung truc X/Y/Z rieng dung truc, attribute ap vao tay do goc ngon doi dung,
// group chon ca nhom du so luong, layer tat an + khong chon duoc, doi space giu
// nguyen vi tri the gioi (sai so < 0,001 mm), doi ten dung quy uoc + trung ten tu
// sua, mirror sai so ~0 + bao dung controller khong mirror duoc, preset 3 loai
// khac nhau dung, save/load round-trip khop 100%, khoi phuc mac dinh dung.
// Fixture: rig 9 controller, co chuoi cha xoay 90° quanh Z (arm_L) de space
// phai tinh qua ma tran xoay that, khong chi cong vector.
import assert from 'node:assert/strict';

import {
  WINDOW_SPEC_100, CONTROLLER_SETTINGS_ITEMS, CONTROLLER_PRESETS,
  createController, createControllerState, findController, listControllers,
  setSelectable, toggleSelectable, setSelectableAll, isSelectable,
  isControllerVisible, selectController, getSelectedControllers,
  setTransformLock, lockRotationAxis, lockScaleAxis, lockPositionAxis,
  isTransformLocked, measureTransformDelta,
  tryApplyTransform, tryMove, tryRotate, tryRotateAxis, tryScale, tryScaleAxis,
  addCustomAttribute, setCustomAttribute, removeCustomAttribute,
  getCustomAttribute, listCustomAttributes,
  applyHandOpenAttribute, applyControllerAttributeToHandPose,
  createGroup, addControllerToGroup, removeControllerFromGroup,
  selectGroup, setGroupVisible, deleteGroup,
  createLayer, assignControllerToLayer, setLayerEnabled, setLayerLocked, layerStatus,
  computeWorldTransform, descendantsOf, listParentSpaces,
  setParentSpace, toWorldSpace, toLocalSpace,
  renameController, renameWithConvention, ensureUniqueNames,
  mirrorController, mirrorControllers,
  listPresets, applyPreset,
  serializeControllerSettings, deserializeControllerSettings,
  resetToDefaults, getControllerSettingsSummary,
} from '../js/riga2/100-controller-settings.js';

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
  assert.equal(a.length, b.length, `${label}: do dai vec khac nhau`);
  for (let i = 0; i < a.length; i++) approx(a[i], b[i], tol, `${label}[${i}]`);
};

// --- Fixture ------------------------------------------------------------------
// master (world) -> spine -> arm_L (xoay Z 90°) -> hand_L
// hand_L world = [-0.2, 1.4, 0]: master [0,1.5,0] + spine [0,0.1,0]
//   + arm_L [-0.2,0.1,0] + R_z(90°) * [-0.3,0,0] = [0,-0.3,0].
function goodState() {
  return createControllerState([
    { id: 'master', name: 'master', role: 'master', side: 'C', position: [0, 1.5, 0], space: 'world', parentId: null },
    { id: 'spine', name: 'spine', role: 'control', side: 'C', position: [0, 0.1, 0], parentId: 'master' },
    { id: 'arm_L', name: 'arm_L', role: 'control', side: 'L', position: [-0.2, 0.1, 0], rotationDeg: [0, 0, 90], parentId: 'spine' },
    { id: 'hand_L', name: 'hand_L', role: 'control', side: 'L', bone: 'hand_L', position: [-0.3, 0, 0], parentId: 'arm_L' },
    { id: 'arm_R', name: 'arm_R', role: 'control', side: 'R', position: [0.2, 0.1, 0], rotationDeg: [0, 0, -90], parentId: 'spine' },
    { id: 'hand_R', name: 'hand_R', role: 'control', side: 'R', bone: 'hand_R', position: [0.3, 0, 0], parentId: 'arm_R' },
    { id: 'foot_L', name: 'foot_L', role: 'control', side: 'L', position: [-0.1, 0.05, 0], parentId: 'master' },
    { id: 'mech_01', name: 'mech_01', role: 'mechanism', side: 'C', position: [0, 1.2, -0.1], parentId: 'master' },
    { id: 'hips', name: 'hips', role: 'control', side: 'C', position: [0, 1.0, 0], parentId: 'master' },
  ], { name: 'TestRig' });
}
function handPose() {
  // Ten ngon theo module 32: indexProximal_L, middleIntermediate_L, ...
  const pose = {};
  const fingers = {
    thumb: ['Base', 'Proximal', 'Distal', 'Tip'],
    index: ['Proximal', 'Intermediate', 'Distal', 'Tip'],
    middle: ['Proximal', 'Intermediate', 'Distal', 'Tip'],
    ring: ['Proximal', 'Intermediate', 'Distal', 'Tip'],
    pinky: ['Proximal', 'Intermediate', 'Distal', 'Tip'],
  };
  for (const [f, segs] of Object.entries(fingers)) {
    for (const s of segs) pose[`${f}${s}_L`] = { rotDeg: [0, 0, 0] };
  }
  return pose;
}

// --- 0. Spec + factory ---------------------------------------------------------
check('0 spec: cua so co du 12 muc, dung thu tu + tab RIGA 2.3', () => {
  assert.equal(CONTROLLER_SETTINGS_ITEMS.length, 12);
  assert.equal(CONTROLLER_SETTINGS_ITEMS[0].id, 'selectable');
  assert.equal(CONTROLLER_SETTINGS_ITEMS[11].id, 'mirroring');
  assert.equal(WINDOW_SPEC_100.items.length, 12);
  assert.equal(WINDOW_SPEC_100.tab, 'RIGA 2.3');
  assert.equal(WINDOW_SPEC_100.title, 'Controller Settings / Cài đặt Controller');
});
check('0 factory: controller mac dinh day du truong, role sai throw', () => {
  const c = createController({ id: 'c1', name: 'ctrl_1' });
  assert.deepEqual(c.position, [0, 0, 0]);
  assert.deepEqual(c.scale, [1, 1, 1]);
  assert.equal(c.selectable, true);
  assert.equal(c.space, 'local');
  assert.deepEqual(c.locked.position, [false, false, false]);
  assert.deepEqual(c.customAttributes, {});
  assert.throws(() => createController({ id: 'c2', name: 'x', role: 'nope' }), /role/);
  assert.throws(() => createController({ id: 'c3' }), /name/);
});
check('0 find: tim theo id + theo ten, khong co tra null', () => {
  const s = goodState();
  assert.equal(findController(s, 'hand_L').id, 'hand_L');
  assert.equal(findController(s, 'arm_R').name, 'arm_R');
  assert.equal(findController(s, 'khong-co'), null);
  assert.equal(listControllers(s, { side: 'L' }).length, 3); // arm_L, hand_L, foot_L
  assert.equal(listControllers(s, { role: 'mechanism' }).length, 1);
});

// --- 1. Selectable State -------------------------------------------------------
check('1 selectable: tat chon thi select that bai + ly do ro, bat lai chon duoc', () => {
  const s = goodState();
  const r1 = setSelectable(s, 'hand_L', false);
  assert.equal(r1.controller.selectable, false);
  assert.equal(isSelectable(r1.state, 'hand_L'), false);
  const sel = selectController(r1.state, 'hand_L');
  assert.equal(sel.ok, false);
  assert.ok(sel.reason.includes('không chọn được'), `reason: ${sel.reason}`);
  assert.deepEqual(sel.selected, []);
  const r2 = toggleSelectable(r1.state, 'hand_L');
  assert.equal(r2.selectable, true);
  assert.equal(selectController(r2.state, 'hand_L').ok, true);
  assert.deepEqual(selectController(r2.state, 'hand_L').selected, ['hand_L']);
  assert.equal(getSelectedControllers(r2.state).length, 0); // selectController cu chua ap state
  const selState = selectController(r2.state, 'hand_L').state;
  assert.equal(getSelectedControllers(selState)[0].name, 'hand_L');
});
check('1 selectable: tat tat ca (9 controller) + bat lai du so', () => {
  const s = goodState();
  const off = setSelectableAll(s, false);
  assert.equal(off.changed, 9);
  assert.equal(listControllers(off.state, { selectable: false }).length, 9);
  assert.equal(selectController(off.state, 'spine').ok, false);
  const on = setSelectableAll(off.state, true);
  assert.equal(on.changed, 9);
  assert.equal(selectController(on.state, 'spine').ok, true);
});
check('1 selectable: khong mutate input', () => {
  const s = goodState();
  const snap = JSON.stringify(s);
  setSelectable(s, 'hand_L', false);
  setSelectableAll(s, false);
  selectController(s, 'hand_L');
  assert.equal(JSON.stringify(s), snap);
});

// --- 2. Transform Lock ---------------------------------------------------------
check('2 transform lock: khoa roi thu doi tra loi "da khoa" + giu nguyen gia tri', () => {
  const s = goodState();
  const locked = setTransformLock(s, 'hand_L', true);
  assert.equal(isTransformLocked(locked.state, 'hand_L').all, true);
  const before = findController(locked.state, 'hand_L');
  const r = tryApplyTransform(locked.state, 'hand_L', {
    position: [1, 2, 3], rotationDeg: [10, 20, 30], scale: [2, 2, 2],
  });
  assert.equal(r.ok, false);
  assert.ok(r.error.includes('đã khóa'), `error: ${r.error}`);
  assert.deepEqual(r.after.position, before.position);
  assert.deepEqual(r.after.rotationDeg, before.rotationDeg);
  assert.deepEqual(r.after.scale, before.scale);
  assert.equal(r.delta.positionMm, 0);
  assert.equal(r.delta.rotationDeg, 0);
  assert.equal(r.delta.scaleDelta, 0);
  // Mo khoa -> doi duoc het.
  const unlocked = setTransformLock(r.state, 'hand_L', false);
  const r2 = tryApplyTransform(unlocked.state, 'hand_L', { position: [1, 2, 3] });
  assert.equal(r2.ok, true);
  assert.deepEqual(r2.after.position, [1, 2, 3]);
  assert.deepEqual(r2.delta.changedAxes.position, ['X', 'Y', 'Z']);
});
check('2 transform lock: khoa 1 phan — truc mo doi duoc, truc khoa bi chan', () => {
  const s = goodState();
  const st = setTransformLock(s, 'arm_L', true, { position: [true, false, true] }).state;
  const r = tryMove(st, 'arm_L', [9, 9, 9]);
  assert.equal(r.ok, true);
  assert.deepEqual(r.blocked.position, ['X', 'Z']);
  assert.deepEqual(r.applied.position, ['Y']);
  assert.equal(r.after.position[1], 9);
  assert.equal(r.after.position[0], -0.2); // X giu nguyen
  assert.equal(r.after.position[2], 0); // Z giu nguyen (arm_L z = 0)
});

// --- 3. Rotation Lock ----------------------------------------------------------
check('3 rotation lock: khoa rieng truc Y — X/Z xoay duoc, Y dung yen 0 doi', () => {
  const s = goodState();
  const st = lockRotationAxis(s, 'hand_L', 'Y', true).state;
  assert.deepEqual(isTransformLocked(st, 'hand_L').rotation, [false, true, false]);
  const rx = tryRotateAxis(st, 'hand_L', 'X', 30);
  assert.equal(rx.ok, true);
  assert.equal(rx.after.rotationDeg[0], 30);
  const ry = tryRotateAxis(rx.state, 'hand_L', 'Y', 30);
  assert.equal(ry.ok, false);
  assert.ok(ry.error.includes('đã khóa'));
  assert.equal(ry.after.rotationDeg[1], 0);
  assert.equal(ry.delta.rotationDeg, 0);
  const rz = tryRotateAxis(ry.state, 'hand_L', 'Z', -15);
  assert.equal(rz.ok, true);
  assert.equal(rz.after.rotationDeg[2], -15);
  // Khoa ca X: thu xoay vector day du — chi Z ap duoc.
  const st2 = lockRotationAxis(rz.state, 'hand_L', 'X', true).state;
  const rv = tryRotate(st2, 'hand_L', [99, 99, 45]);
  assert.equal(rv.ok, true);
  assert.deepEqual(rv.blocked.rotation, ['X', 'Y']);
  assert.deepEqual(rv.applied.rotation, ['Z']);
  assert.equal(rv.after.rotationDeg[0], 30); // X giu 30 cu
  assert.equal(rv.after.rotationDeg[2], 45);
});
check('3 rotation lock: khoa tung truc X roi Z rieng — moi truc do dung', () => {
  const s = goodState();
  const stX = lockRotationAxis(s, 'spine', 'X', true).state;
  assert.equal(tryRotateAxis(stX, 'spine', 'X', 10).ok, false);
  assert.equal(tryRotateAxis(stX, 'spine', 'Y', 10).ok, true);
  const stZ = lockRotationAxis(s, 'spine', 'Z', true).state;
  assert.equal(tryRotateAxis(stZ, 'spine', 'Z', 10).ok, false);
  assert.equal(tryRotateAxis(stZ, 'spine', 'X', 10).ok, true);
});

// --- 4. Scale Lock -------------------------------------------------------------
check('4 scale lock: khoa rieng truc X — Y/Z doi duoc, X dung yen', () => {
  const s = goodState();
  const st = lockScaleAxis(s, 'hand_L', 'X', true).state;
  const rx = tryScaleAxis(st, 'hand_L', 'X', 2);
  assert.equal(rx.ok, false);
  assert.ok(rx.error.includes('đã khóa'));
  assert.equal(rx.after.scale[0], 1);
  const ry = tryScaleAxis(rx.state, 'hand_L', 'Y', 1.5);
  assert.equal(ry.ok, true);
  assert.equal(ry.after.scale[1], 1.5);
  assert.equal(ry.after.scale[0], 1);
  const rz = tryScaleAxis(ry.state, 'hand_L', 'Z', 0.5);
  assert.equal(rz.ok, true);
  assert.equal(rz.after.scale[2], 0.5);
  // Mo khoa X -> doi duoc.
  const st2 = lockScaleAxis(rz.state, 'hand_L', 'X', false).state;
  assert.equal(tryScaleAxis(st2, 'hand_L', 'X', 2).after.scale[0], 2);
});
check('4 scale lock: tryScale vector — truc khoa chan, truc mo ap dung', () => {
  const s = goodState();
  let st = lockScaleAxis(s, 'arm_L', 'Y', true).state;
  st = lockPositionAxis(st, 'arm_L', 'Z', true).state;
  const r = tryApplyTransform(st, 'arm_L', { scale: [2, 2, 2], position: [0, 0, 9] });
  assert.equal(r.ok, true);
  assert.deepEqual(r.blocked.scale, ['Y']);
  assert.deepEqual(r.blocked.position, ['Z']);
  assert.equal(r.after.scale[1], 1);
  assert.equal(r.after.position[2], 0); // arm_L z = 0
  assert.equal(r.after.scale[0], 2);
});

// --- 5. Custom Attributes -------------------------------------------------------
check('5 attribute: them/sua/xoa 3 kieu (so/chuoi/bat-tat) + kieu sai throw', () => {
  const s = goodState();
  let st = addCustomAttribute(s, 'hand_L', { name: 'handOpen', type: 'number', value: 1, min: 0, max: 1 }).state;
  st = addCustomAttribute(st, 'hand_L', { name: 'label', type: 'string', value: 'tay trai' }).state;
  st = addCustomAttribute(st, 'hand_L', { name: 'ikEnabled', type: 'boolean', value: true }).state;
  assert.equal(listCustomAttributes(st, 'hand_L').length, 3);
  assert.equal(getCustomAttribute(st, 'hand_L', 'handOpen').value, 1);
  assert.equal(getCustomAttribute(st, 'hand_L', 'label').value, 'tay trai');
  assert.throws(() => addCustomAttribute(st, 'hand_L', { name: 'bad', type: 'number', value: 'x' }), /number/);
  assert.throws(() => addCustomAttribute(st, 'hand_L', { name: 'handOpen', type: 'number', value: 0.5 }), /đã có attribute/);
  const set = setCustomAttribute(st, 'hand_L', 'handOpen', 0.5);
  assert.equal(set.attribute.value, 0.5);
  // Kep min/max: set 5 -> kep ve 1, bao clamped.
  const clampR = setCustomAttribute(set.state, 'hand_L', 'handOpen', 5);
  assert.equal(clampR.attribute.value, 1);
  assert.equal(clampR.clamped, true);
  const del = removeCustomAttribute(clampR.state, 'hand_L', 'label');
  assert.equal(del.removed, 'label');
  assert.equal(getCustomAttribute(del.state, 'hand_L', 'label'), null);
  assert.throws(() => removeCustomAttribute(del.state, 'hand_L', 'label'), /không có attribute/);
});
check('5 attribute: handOpen ap vao pose tay — goc ngon doi dung (1->0°, 0.5->45°, 0->90°)', () => {
  const pose0 = handPose();
  const open = applyHandOpenAttribute(pose0, 'L', 1);
  assert.equal(open.curlDeg, 0);
  assert.equal(open.fingerAnglesDeg.index, 0);
  assert.equal(open.fingerAnglesDeg.middle, 0);
  assert.equal(open.changedBones.length, 0); // pose goc da 0°
  const half = applyHandOpenAttribute(pose0, 'L', 0.5);
  assert.equal(half.curlDeg, 45);
  assert.equal(half.fingerAnglesDeg.index, 45);
  assert.equal(half.fingerAnglesDeg.pinky, 45);
  assert.equal(half.fingerAnglesDeg.thumb, 45);
  assert.equal(half.changedBones.length, 15); // 5 ngon x 3 dot (khong tinh tip)
  assert.equal(half.pose.indexProximal_L.rotDeg[2], 45);
  const fist = applyHandOpenAttribute(pose0, 'L', 0);
  assert.equal(fist.curlDeg, 90);
  assert.equal(fist.fingerAnglesDeg.ring, 90);
  assert.throws(() => applyHandOpenAttribute(pose0, 'L', 1.5), /0\.\.1/);
  assert.throws(() => applyHandOpenAttribute(pose0, 'X', 0.5), /side/);
});
check('5 attribute: doc attribute tu controller roi ap vao pose (truoc/sau do duoc)', () => {
  const s = goodState();
  let st = addCustomAttribute(s, 'hand_L', { name: 'handOpen', type: 'number', value: 1, min: 0, max: 1 }).state;
  const pose0 = handPose();
  const r1 = applyControllerAttributeToHandPose(st, 'hand_L', 'handOpen', pose0, 'L');
  assert.equal(r1.appliedValue, 1);
  assert.equal(r1.fingerAnglesDeg.index, 0);
  st = setCustomAttribute(st, 'hand_L', 'handOpen', 0.25).state;
  const r2 = applyControllerAttributeToHandPose(st, 'hand_L', 'handOpen', pose0, 'L');
  assert.equal(r2.appliedValue, 0.25);
  assert.equal(r2.curlDeg, 67.5); // (1-0.25)*90
  assert.equal(r2.fingerAnglesDeg.middle, 67.5);
  assert.throws(() => applyControllerAttributeToHandPose(st, 'hand_L', 'khong-co', pose0, 'L'), /không có attribute/);
});

// --- 6. Control Groups -----------------------------------------------------------
check('6 group: tao nhom + chon ca nhom du so luong + them/bot', () => {
  const s = goodState();
  let st = createGroup(s, 'Arm_L', ['arm_L', 'hand_L']).state;
  st = createGroup(st, 'Arm_L2', []).state;
  const sel = selectGroup(st, 'Arm_L');
  assert.equal(sel.ok, true);
  assert.deepEqual(sel.selected, ['arm_L', 'hand_L']);
  assert.equal(getSelectedControllers(sel.state).length, 2);
  const added = addControllerToGroup(sel.state, 'Arm_L', 'foot_L');
  assert.equal(added.group.controllerIds.length, 3);
  const sel2 = selectGroup(added.state, 'Arm_L');
  assert.equal(sel2.selected.length, 3);
  const removed = removeControllerFromGroup(sel2.state, 'Arm_L', 'foot_L');
  assert.equal(removed.removed, 1);
  assert.equal(removed.group.controllerIds.length, 2);
  const del = deleteGroup(removed.state, 'Arm_L');
  assert.equal(del.deleted.name, 'Arm_L');
  assert.equal(del.state.groups.length, 1); // con Arm_L2
  assert.throws(() => createGroup(s, 'Arm_L', ['arm_L']) && createGroup(createGroup(s, 'Arm_L', []).state, 'Arm_L', []), /đã có nhóm/);
});
check('6 group: an ca nhom -> controller an + khong chon duoc; hien lai chon duoc', () => {
  const s = goodState();
  const st = createGroup(s, 'Arm_L', ['arm_L', 'hand_L']).state;
  const hid = setGroupVisible(st, 'Arm_L', false);
  assert.deepEqual(hid.affected, ['arm_L', 'hand_L']);
  assert.equal(isControllerVisible(hid.state, 'hand_L'), false);
  assert.equal(isSelectable(hid.state, 'hand_L'), false);
  const sel = selectGroup(hid.state, 'Arm_L');
  assert.equal(sel.ok, false);
  assert.ok(sel.reason.includes('không có controller nào chọn được'));
  const shown = setGroupVisible(hid.state, 'Arm_L', true);
  assert.equal(isControllerVisible(shown.state, 'hand_L'), true);
  assert.equal(selectGroup(shown.state, 'Arm_L').selected.length, 2);
});

// --- 7. Control Layers -------------------------------------------------------------
check('7 layer: tat lop -> controller visible:false + khong chon duoc; bat lai duoc', () => {
  const s = goodState();
  let st = createLayer(s, 'Mechanism', ['mech_01', 'spine']).state;
  const off = setLayerEnabled(st, 'Mechanism', false);
  assert.equal(off.layer.enabled, false);
  assert.equal(off.affected.length, 2);
  assert.ok(off.affected.every((a) => a.visible === false && a.selectable === false));
  assert.equal(isControllerVisible(off.state, 'mech_01'), false);
  assert.equal(isSelectable(off.state, 'mech_01'), false);
  assert.equal(selectController(off.state, 'mech_01').ok, false);
  // Controller ngoai lop van chon duoc.
  assert.equal(selectController(off.state, 'hand_L').ok, true);
  const on = setLayerEnabled(off.state, 'Mechanism', true);
  assert.equal(isControllerVisible(on.state, 'mech_01'), true);
  assert.equal(isSelectable(on.state, 'mech_01'), true);
  const status = layerStatus(on.state, 'Mechanism');
  assert.equal(status.enabled, true);
  assert.equal(status.controllers.length, 2);
  assert.ok(status.controllers.every((c) => c.selectable === true));
});
check('7 layer: lop khoa -> khong chon duoc (du van hien); doi lop go khoi lop cu', () => {
  const s = goodState();
  let st = createLayer(s, 'L1', ['hand_L']).state;
  st = createLayer(st, 'L2', []).state;
  const locked = setLayerLocked(st, 'L1', true);
  assert.equal(isSelectable(locked.state, 'hand_L'), false);
  assert.equal(isControllerVisible(locked.state, 'hand_L'), true); // van hien, chi khong chon
  const moved = assignControllerToLayer(locked.state, 'L2', 'hand_L');
  assert.deepEqual(moved.layer.controllerIds, ['hand_L']);
  assert.equal(layerStatus(moved.state, 'L1').controllers.length, 0);
  assert.equal(isSelectable(moved.state, 'hand_L'), true); // L2 khong khoa
});

// --- 8. Parent Space -----------------------------------------------------------------
check('8 parent space: doi cha giu nguyen vi tri the gioi (sai so < 0,001 mm)', () => {
  const s = goodState();
  const before = computeWorldTransform(s, 'hand_L');
  approxVec(before.position, [-0.2, 1.4, 0], 1e-6, 'hand_L world truoc');
  const r = setParentSpace(s, 'hand_L', 'spine'); // doi cha arm_L -> spine
  assert.ok(r.errorMm < 0.001, `errorMm ${r.errorMm}`);
  approxVec(r.worldAfter.position, r.worldBefore.position, 1e-6, 'world sau doi cha');
  assert.equal(r.controller.parentId, 'spine');
  // Doi ve world (khong cha) roi ve arm_L — van giu the gioi.
  const r2 = setParentSpace(r.state, 'hand_L', 'world');
  assert.ok(r2.errorMm < 0.001, `errorMm ${r2.errorMm}`);
  assert.equal(r2.controller.parentId, null);
  const r3 = setParentSpace(r2.state, 'hand_L', 'arm_L');
  assert.ok(r3.errorMm < 0.001, `errorMm ${r3.errorMm}`);
  approxVec(r3.controller.position, [-0.3, 0, 0], 1e-6, 'local ve dung arm_L');
});
check('8 parent space: chu trinh + tu lam cha + parent khong co deu throw', () => {
  const s = goodState();
  assert.throws(() => setParentSpace(s, 'spine', 'hand_L'), /chu trình/);
  assert.throws(() => setParentSpace(s, 'spine', 'spine'), /chính nó/);
  assert.throws(() => setParentSpace(s, 'spine', 'khong-co'), /không có parent/);
  const spaces = listParentSpaces(s, 'spine');
  assert.equal(spaces[0].id, 'world');
  assert.ok(!spaces.some((x) => x.id === 'spine'), 'khong liet ke chinh no');
  assert.ok(!spaces.some((x) => x.id === 'hand_L'), 'khong liet ke hau due');
  assert.ok(spaces.some((x) => x.id === 'master'), 'co master');
  assert.deepEqual(descendantsOf(s, 'spine').sort(), ['arm_L', 'arm_R', 'hand_L', 'hand_R']);
});

// --- 9. World Space ------------------------------------------------------------------
check('9 world space: sang world giu nguyen vi tri the gioi; ve tra dung space cu', () => {
  const s = goodState();
  const before = computeWorldTransform(s, 'hand_L');
  const r = toWorldSpace(s, 'hand_L');
  assert.equal(r.controller.space, 'world');
  assert.deepEqual(r.controller.position, before.position);
  approxVec(r.controller.position, [-0.2, 1.4, 0], 1e-6, 'world pos');
  assert.deepEqual(r.controller.rotationDeg, [0, 0, 90]); // xoay the gioi qua arm_L
  assert.ok(r.errorMm < 0.001, `errorMm ${r.errorMm}`);
  assert.equal(r.previousSpace.space, 'local');
  assert.equal(r.previousSpace.parentId, 'arm_L');
  const back = toLocalSpace(r.state, 'hand_L');
  assert.equal(back.controller.space, 'local');
  assert.equal(back.controller.parentId, 'arm_L');
  approxVec(back.controller.position, [-0.3, 0, 0], 1e-6, 'local ve dung');
  approxVec(back.controller.rotationDeg, [0, 0, 0], 1e-6, 'xoay local ve dung');
  assert.ok(back.errorMm < 0.001, `errorMm ${back.errorMm}`);
  approxVec(back.worldAfter.position, before.position, 1e-6, 'world sau khi ve');
});

// --- 10. Local Space ------------------------------------------------------------------
check('10 local space: controller world -> local theo cha chi dinh, the gioi khong doi', () => {
  const s = goodState();
  const w = toWorldSpace(s, 'hand_L');
  assert.equal(w.controller.space, 'world');
  const local = toLocalSpace(w.state, 'hand_L', 'arm_L');
  assert.equal(local.controller.space, 'local');
  assert.equal(local.controller.parentId, 'arm_L');
  approxVec(local.controller.position, [-0.3, 0, 0], 1e-6, 'local theo arm_L');
  assert.ok(local.errorMm < 0.001, `errorMm ${local.errorMm}`);
  // Local khong cha (goc rig) == gia tri the gioi.
  const w2 = toWorldSpace(s, 'foot_L');
  const local0 = toLocalSpace(w2.state, 'foot_L', 'world');
  assert.equal(local0.controller.parentId, null);
  approxVec(local0.controller.position, computeWorldTransform(s, 'foot_L').position, 1e-6, 'local goc = world');
  assert.ok(local0.errorMm < 0.001, `errorMm ${local0.errorMm}`);
});

// --- 11. Controller Naming ---------------------------------------------------------------
check('11 naming: doi theo quy uoc prefix + hau to trai/phai dung', () => {
  const s = goodState();
  const r = renameWithConvention(s, { prefix: 'CTRL_', sideSuffix: true });
  const names = Object.fromEntries(r.state.controllers.map((c) => [c.id, c.name]));
  assert.equal(names.arm_L, 'CTRL_arm_L');
  assert.equal(names.hand_R, 'CTRL_hand_R');
  assert.equal(names.hips, 'CTRL_hips'); // C: khong them hau to
  assert.equal(names.mech_01, 'CTRL_mech_01');
  assert.equal(r.renamed.length, 9);
  // Chay lai lan 2 khong cong don prefix.
  const r2 = renameWithConvention(r.state, { prefix: 'CTRL_', sideSuffix: true });
  assert.equal(r2.renamed.length, 0);
  assert.equal(findController(r2.state, 'CTRL_hand_L').id, 'hand_L');
});
check('11 naming: trung ten bao ro + goi y ten khong trung; ensureUniqueNames tu sua', () => {
  const s = goodState();
  const dup = renameController(s, 'hand_L', 'arm_R');
  assert.equal(dup.ok, false);
  assert.ok(dup.error.includes('trùng tên'));
  assert.equal(dup.suggested, 'arm_R_01');
  assert.equal(findController(dup.state, 'hand_L').name, 'hand_L'); // chua doi
  const ok = renameController(s, 'hand_L', 'hand_L_new');
  assert.equal(ok.ok, true);
  assert.equal(ok.controller.name, 'hand_L_new');
  // 2 controller cung ten -> ensureUniqueNames giu ten dau, sua ten sau.
  const s2 = createControllerState([
    { id: 'a', name: 'ctrl' }, { id: 'b', name: 'ctrl' }, { id: 'c', name: 'ctrl' },
  ]);
  const fixed = ensureUniqueNames(s2);
  assert.equal(fixed.duplicates.length, 1);
  assert.deepEqual(fixed.duplicates[0].ids, ['a', 'b', 'c']);
  assert.equal(fixed.renamed.length, 2);
  const finalNames = fixed.state.controllers.map((c) => c.name);
  assert.deepEqual(finalNames, ['ctrl', 'ctrl_01', 'ctrl_02']);
  assert.equal(new Set(finalNames).size, 3);
});

// --- 12. Controller Mirroring ---------------------------------------------------------------
check('12 mirror: mirror 1 controller — ten doi xung, vi tri X dao dau, xoay guong', () => {
  const s = goodState();
  const r = mirrorController(s, 'hand_L');
  assert.equal(r.ok, true);
  assert.equal(r.controller.name, 'hand_R');
  assert.equal(r.controller.side, 'R');
  approxVec(r.controller.position, [0.2, 1.4, 0], 1e-6, 'vi tri guong (world)');
  assert.equal(r.controller.space, 'world');
  // Attribute + lock copy theo goc.
  const s2 = addCustomAttribute(goodState(), 'hand_L', { name: 'handOpen', type: 'number', value: 0.25, min: 0, max: 1 }).state;
  const r2 = mirrorController(s2, 'hand_L');
  assert.equal(r2.controller.customAttributes.handOpen.value, 0.25);
});
check('12 mirror: mirror ca rig — tao dung controller doi xung, sai so ~0, bao dung khong mirror duoc', () => {
  const s = createControllerState([
    { id: 'arm_L', name: 'arm_L', role: 'control', side: 'L', position: [-0.2, 1.1, 0], rotationDeg: [0, 0, 90], parentId: null },
    { id: 'hand_L', name: 'hand_L', role: 'control', side: 'L', position: [-0.5, 1.1, 0], rotationDeg: [0, 0, 30], parentId: null },
    { id: 'hips', name: 'hips', role: 'control', side: 'C', position: [0, 1.0, 0], parentId: null },
    { id: 'mech_01', name: 'mech_01', role: 'mechanism', side: 'C', position: [0, 1.2, -0.1], parentId: null },
  ]);
  const r = mirrorControllers(s);
  assert.equal(r.created.length, 2);
  assert.deepEqual(r.created.map((c) => c.name).sort(), ['arm_R', 'hand_R']);
  assert.equal(r.state.controllers.length, 6);
  assert.equal(r.unmirrorable.length, 2);
  assert.deepEqual(r.unmirrorable.map((u) => u.name).sort(), ['hips', 'mech_01']);
  assert.ok(r.unmirrorable.every((u) => u.reason.includes('không mirror được') || u.reason.includes('không có hậu tố')),
    `reasons: ${JSON.stringify(r.unmirrorable)}`);
  // Sai so doi xung ~0.
  assert.ok(r.symmetry.maxAngleDiffDeg < 0.001, `maxAngle ${r.symmetry.maxAngleDiffDeg}`);
  assert.ok(r.symmetry.maxPosDiffMm < 0.001, `maxPos ${r.symmetry.maxPosDiffMm}`);
  assert.equal(r.symmetry.symmetric, true);
  assert.equal(r.symmetry.comparedBones, 4); // pose day du: 2 cap x 2 phia
  // Mirror lan 2: doi xung da ton tai -> bo qua, bao ro.
  const r2 = mirrorControllers(r.state);
  assert.equal(r2.created.length, 0);
  assert.ok(r2.unmirrorable.some((u) => u.reason.includes('đã tồn tại')));
});
check('12 mirror: mirror 2 lan ve dung goc (ten + vi tri)', () => {
  const s = goodState();
  const once = mirrorController(s, 'arm_L');
  assert.equal(once.ok, true);
  const st = createControllerState([once.controller]);
  const twice = mirrorController(st, once.controller.id);
  assert.equal(twice.ok, true);
  assert.equal(twice.controller.name, 'arm_L');
  approxVec(twice.controller.position, computeWorldTransform(s, 'arm_L').position, 1e-6, 'mirror 2 lan ve vi tri goc');
});

// --- Preset -----------------------------------------------------------------------------------
check('preset: 3 preset tra bo cai dat khac nhau dung dinh nghia', () => {
  const s = goodState();
  assert.deepEqual(listPresets(), ['animator', 'rigger', 'review']);
  const anim = applyPreset(s, 'animator');
  assert.equal(anim.summary.locked, 0);
  assert.equal(anim.summary.hidden, 1); // mech_01
  assert.equal(anim.summary.selectable, 9);
  assert.equal(findController(anim.state, 'mech_01').visible, false);
  assert.equal(findController(anim.state, 'hand_L').visible, true);
  const rig = applyPreset(s, 'rigger');
  assert.equal(rig.summary.visible, 9);
  assert.equal(rig.summary.hidden, 0);
  assert.equal(rig.summary.locked, 0);
  const rev = applyPreset(s, 'review');
  assert.equal(rev.summary.locked, 9);
  assert.equal(rev.summary.selectable, 0);
  assert.equal(rev.summary.visible, 9); // chi xem: van hien het
  assert.equal(isTransformLocked(rev.state, 'hand_L').all, true);
  assert.equal(isSelectable(rev.state, 'hand_L'), false);
  // Preset khac nhau that (summary khac nhau).
  assert.notDeepEqual(anim.summary, rig.summary);
  assert.notDeepEqual(rig.summary, rev.summary);
  assert.throws(() => applyPreset(s, 'khong-co'), /preset/);
});

// --- Save / load / reset -----------------------------------------------------------------------
check('save/load: JSON round-trip khop 100% (controller + group + layer + selection)', () => {
  let s = goodState();
  s = setTransformLock(s, 'hand_L', true).state;
  s = addCustomAttribute(s, 'hand_L', { name: 'handOpen', type: 'number', value: 0.3, min: 0, max: 1 }).state;
  s = createGroup(s, 'Arm_L', ['arm_L', 'hand_L']).state;
  s = createLayer(s, 'Main', ['hand_L', 'arm_L']).state;
  s = selectController(s, 'hand_L').state;
  const json = serializeControllerSettings(s);
  assert.ok(typeof json === 'string' && json.includes('riga2-controller-settings'));
  const loaded = deserializeControllerSettings(json);
  assert.deepEqual(loaded.controllers, s.controllers);
  assert.deepEqual(loaded.groups, s.groups);
  assert.deepEqual(loaded.layers, s.layers);
  assert.deepEqual(loaded.selection, s.selection);
  // Round-trip lan 2 van khop.
  assert.equal(serializeControllerSettings(deserializeControllerSettings(serializeControllerSettings(loaded))), serializeControllerSettings(loaded));
  assert.throws(() => deserializeControllerSettings('khong phai json'), /JSON/);
  assert.throws(() => deserializeControllerSettings('{"kind":"sai"}'), /kind/);
});
check('reset: sua lung tung roi khoi phuc dung mac dinh ban dau', () => {
  const s = goodState();
  const snap = JSON.stringify(s.controllers);
  let st = setTransformLock(s, 'hand_L', true).state;
  st = renameController(st, 'hand_L', 'doi-ten').state;
  st = setSelectable(st, 'spine', false).state;
  st = createGroup(st, 'G', ['hand_L']).state;
  assert.notEqual(JSON.stringify(st.controllers), snap);
  const back = resetToDefaults(st);
  assert.equal(back.restored, true);
  assert.equal(JSON.stringify(back.state.controllers), snap);
  assert.equal(back.state.groups.length, 0);
  assert.equal(back.summary.controllers, 9);
});
check('summary: dem dung theo role/side/khoa/chon duoc', () => {
  const s = goodState();
  const sum = getControllerSettingsSummary(s);
  assert.equal(sum.total, 9);
  assert.equal(sum.byRole.mechanism, 1);
  assert.equal(sum.bySide.L, 3);
  assert.equal(sum.bySide.R, 2);
  assert.equal(sum.bySide.C, 4);
  assert.equal(sum.selectable, 9);
  assert.equal(sum.locked, 0);
  assert.equal(sum.visible, 9);
});

// ===========================================================================
console.log('');
console.log(`TEST 100-controller-settings: ${pass} passed, ${fail} failed (total ${pass + fail})`);
if (fail > 0) {
  console.log('FAILURES:');
  for (const name of failures) console.log(`  - ${name}`);
  process.exit(1);
}
