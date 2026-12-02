// tests/test-87-bone-shapes.mjs — RIGA 2.4 BONESHAPES (module 87)
// Node-only, khong browser, khong three. Chay: node tests/test-87-bone-shapes.mjs
// Exit 1 khi co FAIL. Do that: so xuong gan shape, kich thuoc shape,
// preset round-trip khop 100%, shape theo role (control to / deform nho /
// mechanism an), mesh spec dung quy uoc three.
import assert from 'node:assert/strict';

import {
  BONE_SHAPE_TYPES, ROLE_SHAPE_DEFAULTS, listBoneShapeTypes, createBoneShape,
  shapeToMeshSpec, shapeMaxSizeM, shapeBoundingRadiusM, defaultShapeForRole,
  assignShape, assignShapeForBone, assignShapesForRoles, removeShape, getShape,
  countShapedBones, setShapeSize, scaleShape, setShapeRotation, setShapeOpacity,
  setShapeColor, setShapeVisible, measureShapes, serializeShapes,
  deserializeShapes, saveShapePreset, loadShapePreset, presetToJson, presetFromJson,
} from '../js/riga2/87-bone-shapes.js';

let pass = 0, fail = 0;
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
const approx = (a, b, tol, label) => {
  assert.ok(Math.abs(a - b) <= tol, `${label}: ${a} != ${b} (tol ${tol})`);
};

// Fixture: skeleton nho co du role (theo module 27 BONE_ROLES).
const skel = { bones: [
  { name: 'master', parent: null, pos: [0, 1.6, 0], rollDeg: 0, lengthM: 0.1, role: 'master' },
  { name: 'hips', parent: 'master', pos: [0, 1.0, 0], rollDeg: 0, lengthM: 0.15, role: 'bone' },
  { name: 'spine', parent: 'hips', pos: [0, 1.15, 0], rollDeg: 0, lengthM: 0.3, role: 'bone' },
  { name: 'upperArm_L', parent: 'spine', pos: [-0.2, 1.4, 0], rollDeg: 0, lengthM: 0.28, role: 'deform' },
  { name: 'lowerArm_L', parent: 'upperArm_L', pos: [-0.48, 1.4, 0], rollDeg: 0, lengthM: 0.26, role: 'deform' },
  { name: 'upperArm_R', parent: 'spine', pos: [0.2, 1.4, 0], rollDeg: 0, lengthM: 0.28, role: 'deform' },
  { name: 'ik_hand_L', parent: null, pos: [-0.74, 1.4, 0], rollDeg: 0, lengthM: 0.1, role: 'control' },
  { name: 'ik_hand_R', parent: null, pos: [0.74, 1.4, 0], rollDeg: 0, lengthM: 0.1, role: 'control' },
  { name: 'mech_twist_L', parent: 'upperArm_L', pos: [-0.34, 1.4, 0], rollDeg: 0, lengthM: 0.14, role: 'mechanism' },
  { name: 'finger_L_end', parent: 'lowerArm_L', pos: [-0.74, 1.4, 0], rollDeg: 0, lengthM: 0.05, role: 'end' },
] };

// ===========================================================================
// 87 — THU VIEN + TAO SHAPE
// ===========================================================================
check('87 thu vien: 13 loai shape, co hop/cau/mui ten/hinh nguoi/hinh xuong', () => {
  const types = listBoneShapeTypes();
  assert.equal(types.length, 13, `13 loai: ${types.length}`);
  for (const t of ['box', 'sphere', 'capsule', 'cylinder', 'cone', 'torus', 'arrow', 'cross', 'octahedron', 'plane', 'diamond', 'bone', 'humanoid']) {
    assert.ok(types.includes(t), `thieu loai ${t}`);
    assert.ok(BONE_SHAPE_TYPES[t].geometry, `${t} co geometry`);
    assert.ok(Array.isArray(BONE_SHAPE_TYPES[t].defaultSize), `${t} co defaultSize`);
  }
  assert.equal(BONE_SHAPE_TYPES.arrow.geometry, 'ArrowGeometry');
  assert.equal(BONE_SHAPE_TYPES.humanoid.geometry, 'HumanoidGeometry');
});
check('87 createBoneShape: mac dinh dung thu vien; size so dong deu; loi type la', () => {
  const box = createBoneShape('box');
  assert.equal(box.type, 'box');
  assert.deepEqual(box.size, [0.06, 0.06, 0.06]);
  assert.equal(box.opacity, 1);
  assert.equal(box.visible, true);
  assert.equal(box.wireframe, false);
  const s = createBoneShape('sphere', { size: 0.08, color: '#ff0000', opacity: 0.5 });
  assert.deepEqual(s.size, [0.08, 0.08, 0.08]);
  assert.equal(s.color, '#ff0000');
  assert.equal(s.opacity, 0.5);
  const v = createBoneShape('arrow', { size: [0.05, 0.16, 0.05], rotationDeg: [0, 0, 90] });
  assert.deepEqual(v.size, [0.05, 0.16, 0.05]);
  assert.deepEqual(v.rotationDeg, [0, 0, 90]);
  assert.throws(() => createBoneShape('khongco'), /không hợp lệ/);
  assert.throws(() => createBoneShape('box', { size: 0 }), /size phải > 0/);
  assert.throws(() => createBoneShape('box', { size: [0.1, -1, 0.1] }), /mọi chiều size phải > 0/);
  assert.throws(() => createBoneShape('box', { color: '' }), /color/);
});
check('87 shapeToMeshSpec: Box args = size; Sphere r = sx/2; material dung opacity', () => {
  const spec = shapeToMeshSpec(createBoneShape('box', { size: [0.06, 0.08, 0.1] }));
  assert.equal(spec.geometry.type, 'BoxGeometry');
  assert.deepEqual(spec.geometry.args, [0.06, 0.08, 0.1]);
  assert.equal(spec.material.transparent, false);
  const sph = shapeToMeshSpec(createBoneShape('sphere', { size: 0.1, opacity: 0.5 }));
  assert.equal(sph.geometry.type, 'SphereGeometry');
  assert.equal(sph.geometry.args[0], 0.05);
  assert.equal(sph.material.transparent, true);
  assert.equal(sph.material.opacity, 0.5);
  const cone = shapeToMeshSpec(createBoneShape('cone', { size: [0.06, 0.12, 0.06] }));
  assert.equal(cone.geometry.type, 'ConeGeometry');
  assert.deepEqual(cone.geometry.args, [0.03, 0.12, 16]);
  assert.throws(() => shapeToMeshSpec({ type: 'khongco' }), /không hợp lệ/);
});
check('87 kich thuoc: maxSize + bounding radius dung so', () => {
  const s = createBoneShape('box', { size: [0.06, 0.08, 0.1] });
  assert.equal(shapeMaxSizeM(s), 0.1);
  approx(shapeBoundingRadiusM(s), Math.hypot(0.06, 0.08, 0.1) / 2, 1e-9, 'bounding radius');
  assert.equal(shapeMaxSizeM(createBoneShape('sphere', { size: 0.05 })), 0.05);
});

// ===========================================================================
// 87 — SHAPE THEO ROLE
// ===========================================================================
check('87 defaultShapeForRole: control to ro, deform nho, mechanism an', () => {
  const ctrl = defaultShapeForRole('control', 0.28);
  assert.equal(ctrl.type, 'arrow', 'control = arrow');
  assert.equal(ctrl.visible, true);
  assert.equal(ctrl.color, '#e63946');
  const def = defaultShapeForRole('deform', 0.28);
  assert.equal(def.type, 'sphere', 'deform = sphere');
  assert.ok(shapeMaxSizeM(ctrl) > shapeMaxSizeM(def),
    `control (${shapeMaxSizeM(ctrl)} m) phai to hon deform (${shapeMaxSizeM(def)} m)`);
  approx(shapeMaxSizeM(ctrl), 0.28 * 1.6, 1e-6, 'control size = length * 1.6');
  approx(shapeMaxSizeM(def), 0.28 * 0.6, 1e-6, 'deform size = length * 0.6');
  const mech = defaultShapeForRole('mechanism', 0.14);
  assert.equal(mech.visible, false, 'mechanism an');
  assert.equal(mech.opacity, 0.15, 'mechanism mo');
  const master = defaultShapeForRole('master', 0.1);
  assert.equal(master.type, 'humanoid', 'master = humanoid');
  assert.equal(master.visible, true);
  const fallback = defaultShapeForRole('role_la_khong_co', 0.1);
  assert.equal(fallback.type, 'octahedron', 'role la -> bone mac dinh');
  console.log(`  (control arrow max ${shapeMaxSizeM(ctrl)} m > deform sphere max ${shapeMaxSizeM(def)} m; mechanism visible=false)`);
});
check('87 assignShapesForRoles: gan het 10 xuong, dem dung theo role', () => {
  const r = assignShapesForRoles(skel);
  assert.equal(r.assigned, 10, 'gan 10/10 xuong');
  assert.deepEqual(r.byRole, { master: 1, bone: 2, deform: 3, control: 2, mechanism: 1, end: 1 });
  assert.equal(countShapedBones(r.shapes), 10);
  const m = measureShapes(r.shapes, skel);
  assert.equal(m.assignedCount, 10);
  assert.equal(m.totalBones, 10);
  assert.equal(m.coveragePct, 100);
  assert.equal(m.hiddenCount, 1, 'chi mechanism an');
  assert.equal(m.visibleCount, 9);
  assert.equal(m.byRole.control, 2);
  assert.equal(m.byRole.deform, 3);
  assert.ok(m.maxSizeM > 0.2, `max size ${m.maxSizeM} m (spine octahedron 0,3 m)`);
  approx(m.maxSizeM, 0.3, 1e-6, 'max size = spine octahedron 0,3 m');
  assert.equal(m.byType.arrow, 2);
  assert.equal(m.byType.sphere, 4, 'sphere: 3 deform + 1 end');
  console.log(`  (gan 10/10 xuong, coverage 100%, max size ${m.maxSizeM} m, an 1 mechanism)`);
});

// ===========================================================================
// 87 — GAN / GO / CHINH SHAPE
// ===========================================================================
check('87 assignShape/getShape/removeShape: gan theo ten hoac type string, khong mutate', () => {
  const snap = JSON.stringify({});
  let shapes = {};
  shapes = assignShape(shapes, 'hips', 'octahedron');
  assert.equal(shapes.hips.type, 'octahedron');
  assert.equal(JSON.stringify({}), snap, 'input rong khong bi mutate');
  shapes = assignShape(shapes, 'spine', createBoneShape('capsule', { size: 0.12 }));
  assert.equal(getShape(shapes, 'spine').type, 'capsule');
  assert.equal(getShape(shapes, 'khongco'), null);
  assert.equal(countShapedBones(shapes), 2);
  const removed = removeShape(shapes, 'hips');
  assert.equal(countShapedBones(removed), 1);
  assert.equal(countShapedBones(shapes), 2, 'remove khong mutate map goc');
  assert.throws(() => assignShape(shapes, '', 'box'), /boneName/);
  assert.throws(() => assignShape(shapes, 'hips', 'khongco'), /không hợp lệ/);
  assert.throws(() => assignShape(shapes, 'hips', { type: 'khongco' }), /không hợp lệ/);
});
check('87 assignShapeForBone: kiem tra xuong co trong skeleton + shape mac dinh theo role', () => {
  const r = assignShapeForBone(skel, {}, 'ik_hand_L');
  assert.equal(r.role, 'control');
  assert.equal(r.shapes.ik_hand_L.type, 'arrow');
  assert.equal(r.shapes.ik_hand_L.color, '#e63946');
  const custom = assignShapeForBone(skel, {}, 'hips', createBoneShape('torus', { size: 0.09 }));
  assert.equal(custom.shapes.hips.type, 'torus');
  assert.throws(() => assignShapeForBone(skel, {}, 'khongco'), /không có xương/);
  assert.throws(() => assignShapeForBone({ bones: [] }, {}, 'hips'), /không có xương/);
});
check('87 chinh shape: size/rotation/opacity/color/visible/scale — tra shape moi', () => {
  const s = createBoneShape('box');
  const big = setShapeSize(s, [0.1, 0.2, 0.3]);
  assert.deepEqual(big.size, [0.1, 0.2, 0.3]);
  assert.deepEqual(s.size, [0.06, 0.06, 0.06], 'shape goc khong doi');
  assert.deepEqual(setShapeSize(s, 0.09).size, [0.09, 0.09, 0.09]);
  assert.deepEqual(scaleShape(s, 2).size, [0.12, 0.12, 0.12]);
  assert.deepEqual(setShapeRotation(s, [10, 20, 30]).rotationDeg, [10, 20, 30]);
  assert.equal(setShapeOpacity(s, 0.25).opacity, 0.25);
  assert.equal(setShapeOpacity(s, 2).opacity, 1, 'opacity kep ve 1');
  assert.equal(setShapeOpacity(s, -1).opacity, 0, 'opacity kep ve 0');
  assert.equal(setShapeColor(s, '#00ff00').color, '#00ff00');
  assert.equal(setShapeVisible(s, false).visible, false);
  assert.equal(setShapeVisible(s).visible, true);
  assert.throws(() => setShapeSize(s, 0), /size phải > 0/);
  assert.throws(() => scaleShape(s, -1), /factor phải > 0/);
  assert.throws(() => setShapeRotation(s, [0, 0]), /rotationDeg/);
  assert.throws(() => setShapeOpacity(s, 'mo'), /opacity phải là số/);
});

// ===========================================================================
// 87 — PRESET (JSON round-trip)
// ===========================================================================
check('87 preset round-trip: JSON giu 100% shape (type/size/rotation/color/opacity/visible)', () => {
  const { shapes } = assignShapesForRoles(skel);
  const preset = saveShapePreset(shapes, 'nhanvat2-mac-dinh', { createdAt: '2026-12-02T00:00:00Z' });
  assert.equal(preset.name, 'nhanvat2-mac-dinh');
  assert.equal(preset.version, 1);
  assert.equal(Object.keys(preset.shapes).length, 10);
  const text = presetToJson(preset);
  assert.ok(!text.includes('localStorage'), 'preset khong dung localStorage');
  const back = presetFromJson(text);
  assert.deepEqual(back, shapes, 'preset JSON round-trip khop 100%');
  const loaded = loadShapePreset(preset);
  assert.deepEqual(loaded, shapes, 'load preset object khop 100%');
  const ser = serializeShapes(shapes);
  assert.deepEqual(deserializeShapes(ser), shapes, 'serialize shapes round-trip khop 100%');
  assert.throws(() => loadShapePreset({ ...preset, version: 99 }), /version không hỗ trợ/);
  assert.throws(() => deserializeShapes('khong phai json'), /JSON không hợp lệ/);
  assert.throws(() => deserializeShapes('{"hips":{"type":"khongco"}}'), /không hợp lệ/);
  assert.throws(() => presetFromJson('{'), /JSON không hợp lệ/);
  assert.throws(() => saveShapePreset(shapes, ''), /name phải là chuỗi/);
  console.log(`  (preset '${preset.name}': 10 shape, JSON ${text.length} ky tu, round-trip 100%)`);
});
check('87 measureShapes: chua gan het thi coverage < 100%, avg/max dung so', () => {
  const shapes = {
    hips: createBoneShape('box', { size: 0.1 }),
    spine: createBoneShape('capsule', { size: [0.04, 0.12, 0.04] }),
  };
  const m = measureShapes(shapes, skel);
  assert.equal(m.assignedCount, 2);
  assert.equal(m.coveragePct, 20, '2/10 = 20%');
  approx(m.avgSizeM, (0.1 + 0.12) / 2, 1e-9, 'avg size');
  assert.equal(m.maxSizeM, 0.12);
  const m0 = measureShapes({});
  assert.equal(m0.assignedCount, 0);
  assert.equal(m0.avgSizeM, 0);
  assert.equal(m0.maxSizeM, 0);
  assert.equal(m0.coveragePct, null, 'khong co skeleton -> coverage null');
});

// ===========================================================================
console.log('');
console.log(`TEST 87-bone-shapes: ${pass} passed, ${fail} failed (total ${pass + fail})`);
if (fail > 0) {
  console.log('FAILURES:');
  for (const name of failures) console.log(`  - ${name}`);
  process.exit(1);
}
