// tests/test-104-viewport-views.mjs — RIGA 2.4 CUA SO VIEWPORT VIEWS (module 104)
// Node-only, khong browser, khong three that. Chay: node tests/test-104-viewport-views.mjs
// Exit 1 khi co FAIL. Do that (m/do), khong chi "ton tai":
//   left/right doi xung qua truc X, yaw +-90 do; top/bottom doi xung Y, pitch -/+90 do;
//   perspective FOV dung gia tri dat; orthographic zoom dung ti le 1/scale;
//   luu camera view roi ve lai dung vi tri (sai so 0); wireframe/solid/material/
//   rendered toggle dung mode + so canh/material dem dung; skeleton toggle dung;
//   weight overlay tra mau dung theo weight (1 -> do, 0 -> xanh duong); bone names
//   dung danh sach ten; joint markers dung vi tri khop; grid toggle + o dung;
//   gizmo toggle dung; reset ve mac dinh dung; preset serialize/parse round-trip 100%;
//   che do dang dung bao dung; runAllViewportViews 17/17 pass.
import assert from 'node:assert/strict';

import {
  WINDOW_SPEC_104, VIEW_ITEMS_104, DEFAULT_CAMERA_104, DEFAULT_GRID_104,
  GIZMO_AXES_104, GIZMO_CORNER_104,
  createViewportState, selectBone104, cameraAngles, cameraDistance,
  setLeftView, setRightView, setTopView, setBottomView, setFrontView,
  setPerspectiveView, setOrthographicView,
  saveCameraView, goToCameraView,
  countMeshEdges, setWireframe, setSolid, setMaterialPreview,
  estimateRenderedFps, setRenderedPreview,
  toggleSkeletonOverlay, toggleWeightPaintOverlay,
  toggleBoneNames, toggleJointMarkers,
  gridLineCount, toggleGrid, setGridCellSize, toggleAxisGizmo,
  resetView, createViewPreset, serializeViewPreset, parseViewPreset,
  applyViewPreset, viewPresetRoundTrip, getViewState, runAllViewportViews,
} from '../js/riga2/104-viewport-views.js';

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

// ===========================================================================
// Fixture do (tu tao trong test, khong file ngoai)
// ===========================================================================
// Hop kin 1x1x1 m, tam (0, 0.5, 0): 8 dinh, 12 tam giac, 18 canh duy nhat
// (12 canh hop + 6 duong cheo mat), 2 material.
const CUBE_MESH = {
  positions: [
    [-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 1, -0.5], [-0.5, 1, -0.5],
    [-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 1, 0.5], [-0.5, 1, 0.5],
  ],
  indices: [
    0, 1, 2, 0, 2, 3, 5, 4, 7, 5, 7, 6, 4, 0, 3, 4, 3, 7,
    1, 5, 6, 1, 6, 2, 3, 2, 6, 3, 6, 7, 4, 5, 1, 4, 1, 0,
  ],
  materials: [{ name: 'skin' }, { name: 'cloth' }],
};
const SKELETON = {
  bones: [
    { name: 'hips', pos: [0, 0.92, 0] },
    { name: 'spine', pos: [0, 1.1, 0] },
    { name: 'arm_L', pos: [-0.25, 1.35, 0] },
    { name: 'arm_R', pos: [0.25, 1.35, 0] },
    { name: 'leg_L', pos: [-0.11, 0.5, 0] },
  ],
};
// Weight cho arm_L: dinh 0 -> 1 (do), dinh 1 -> 0 (xanh), dinh 2 -> 0.5, con lai 0.
const WEIGHTS_DATA = {
  positions: CUBE_MESH.positions,
  weights: {
    0: { arm_L: 1 },
    1: { arm_L: 0 },
    2: { arm_L: 0.5 },
    3: { arm_L: 0 },
    4: { arm_L: 0 },
    5: { arm_L: 0 },
    6: { arm_L: 0 },
    7: { arm_L: 0 },
  },
};
const FIXTURES = { mesh: CUBE_MESH, skeleton: SKELETON, weightsData: WEIGHTS_DATA, bone: 'arm_L' };

const fresh = () => createViewportState();
const DEFAULT_DIST = Math.hypot(1.2 - 0.9, 4); // |pos-target| mac dinh = sqrt(0.09+16)

// ===========================================================================
// CUA SO + STATE MAC DINH
// ===========================================================================
check('104 cua so: 17 muc, tab RIGA 2.3, id viewport-views', () => {
  assert.equal(VIEW_ITEMS_104.length, 17);
  assert.equal(WINDOW_SPEC_104.id, 'viewport-views');
  assert.equal(WINDOW_SPEC_104.tab, 'RIGA 2.3');
  assert.equal(WINDOW_SPEC_104.items, 17);
  assert.deepEqual(VIEW_ITEMS_104.map((i) => i.id), [
    'left', 'right', 'top', 'bottom', 'perspective', 'orthographic', 'camera',
    'wireframe', 'solid', 'material', 'rendered', 'skeleton', 'weight',
    'boneNames', 'jointMarkers', 'grid', 'gizmo',
  ]);
  assert.deepEqual(VIEW_ITEMS_104.map((i) => i.num), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17]);
  console.log(`  (17 muc: ${VIEW_ITEMS_104.map((i) => i.name).join(' | ')})`);
});

check('104 state mac dinh: solid + perspective FOV 45 + grid/gizmo bat, skeleton/weight tat', () => {
  const s = fresh();
  assert.equal(s.displayMode, 'solid');
  assert.equal(s.camera.projection, 'perspective');
  assert.equal(s.camera.fovDeg, 45);
  assert.equal(s.camera.orthoScale, 1);
  approxVec(s.camera.position, [0, 1.2, 4], 1e-9, 'pos mac dinh');
  approxVec(s.camera.target, [0, 0.9, 0], 1e-9, 'target mac dinh');
  assert.equal(s.viewDirection, 'front');
  assert.equal(s.overlays.grid, true);
  assert.equal(s.overlays.gizmo, true);
  assert.equal(s.overlays.skeleton, false);
  assert.equal(s.overlays.weightPaint, false);
  assert.equal(s.overlays.boneNames, false);
  assert.equal(s.overlays.jointMarkers, false);
  assert.equal(s.grid.cellSizeM, 0.5);
  assert.equal(s.grid.sizeM, 10);
  assert.equal(s.savedCameraView, null);
  approx(cameraDistance(s.camera), DEFAULT_DIST, 1e-6, 'khoang cach mac dinh');
});

// ===========================================================================
// 1-4. LEFT / RIGHT / TOP / BOTTOM
// ===========================================================================
check('104 muc 1-2: Left/Right doi xung qua truc X, yaw +90/-90 do, pitch 0, giu khoang cach', () => {
  const s = fresh();
  const l = setLeftView(s);
  const r = setRightView(s);
  // Left: camera o -X (target.x - D), Right: +X; doi xung nhau qua target.x = 0.
  approx(l.after.position[0], -r.after.position[0], 1e-6, 'left.x = -right.x');
  approx(l.after.position[1], r.after.position[1], 1e-6, 'left.y = right.y');
  approx(l.after.position[2], r.after.position[2], 1e-6, 'left.z = right.z');
  approxVec(l.after.position, [-DEFAULT_DIST, 0.9, 0], 1e-6, 'left pos');
  approxVec(r.after.position, [DEFAULT_DIST, 0.9, 0], 1e-6, 'right pos');
  approx(l.yawDeg, 90, 1, 'left yaw');
  approx(r.yawDeg, -90, 1, 'right yaw');
  approx(l.pitchDeg, 0, 1, 'left pitch');
  approx(r.pitchDeg, 0, 1, 'right pitch');
  approx(l.distanceM, DEFAULT_DIST, 1e-6, 'left giu khoang cach');
  approx(r.distanceM, DEFAULT_DIST, 1e-6, 'right giu khoang cach');
  assert.equal(l.state.viewDirection, 'left');
  assert.equal(r.state.viewDirection, 'right');
  console.log(`  (left pos [${l.after.position.join(', ')}] yaw ${l.yawDeg}°; right pos [${r.after.position.join(', ')}] yaw ${r.yawDeg}°)`);
});

check('104 muc 3-4: Top/Bottom doi xung Y, pitch -90/+90 do, yaw 0, giu khoang cach', () => {
  const s = fresh();
  const t = setTopView(s);
  const b = setBottomView(s);
  approx(t.after.position[1], 0.9 + DEFAULT_DIST, 1e-6, 'top y');
  approx(b.after.position[1], 0.9 - DEFAULT_DIST, 1e-6, 'bottom y');
  approx(t.after.position[1] - 0.9, -(b.after.position[1] - 0.9), 1e-6, 'top/bottom doi xung Y qua target');
  approxVec(t.after.position, [0, 0.9 + DEFAULT_DIST, 0], 1e-6, 'top pos');
  approxVec(b.after.position, [0, 0.9 - DEFAULT_DIST, 0], 1e-6, 'bottom pos');
  approx(t.pitchDeg, -90, 1, 'top pitch');
  approx(b.pitchDeg, 90, 1, 'bottom pitch');
  approx(t.yawDeg, 0, 1, 'top yaw');
  approx(b.yawDeg, 0, 1, 'bottom yaw');
  approx(t.distanceM, DEFAULT_DIST, 1e-6, 'top giu khoang cach');
  assert.deepEqual(t.after.up, [0, 0, -1], 'top up tranh song song huong nhin');
  assert.equal(t.state.viewDirection, 'top');
  assert.equal(b.state.viewDirection, 'bottom');
  console.log(`  (top pos [${t.after.position.join(', ')}] pitch ${t.pitchDeg}°; bottom pitch ${b.pitchDeg}°)`);
});

check('104 huong nhin: doi huong giu khoang cach hien tai (khong reset ve 4 m)', () => {
  const s0 = fresh();
  const moved = { ...s0, camera: { ...s0.camera, position: [0, 1.2, 6] } }; // cach target 5.0112 m
  const d0 = cameraDistance(moved.camera);
  const l = setLeftView(moved);
  approx(l.distanceM, d0, 1e-6, 'left giu khoang cach 5.0112 m');
  approxVec(l.after.position, [-d0, 0.9, 0], 1e-6, 'left pos theo khoang cach moi');
  assert.throws(() => setLeftView({ ...fresh(), camera: { position: [0, 0, 0] } }), /camera/);
});

// ===========================================================================
// 5-6. PERSPECTIVE / ORTHOGRAPHIC
// ===========================================================================
check('104 muc 5: Perspective FOV dung gia tri dat (30/45/60), mac dinh 45', () => {
  const s = fresh();
  for (const fov of [30, 45, 60]) {
    const r = setPerspectiveView(s, fov);
    assert.equal(r.state.camera.projection, 'perspective');
    assert.equal(r.fovDeg, fov);
    assert.equal(r.state.camera.fovDeg, fov);
  }
  const d = setPerspectiveView(s);
  assert.equal(d.fovDeg, 45, 'mac dinh FOV 45');
  assert.throws(() => setPerspectiveView(s, 0), /fovDeg/);
  assert.throws(() => setPerspectiveView(s, 180), /fovDeg/);
  console.log('  (FOV 30/45/60 deu dung gia tri dat)');
});

check('104 muc 6: Orthographic zoom dung ti le 1/scale (scale 0.5 -> zoom 2, scale 2 -> zoom 0.5)', () => {
  const s = fresh();
  const a = setOrthographicView(s, 0.5);
  assert.equal(a.state.camera.projection, 'orthographic');
  assert.equal(a.orthoScale, 0.5);
  assert.equal(a.zoom, 2);
  const b = setOrthographicView(s, 2);
  assert.equal(b.zoom, 0.5);
  const c = setOrthographicView(s);
  assert.equal(c.orthoScale, 1);
  assert.equal(c.zoom, 1);
  assert.throws(() => setOrthographicView(s, 0), /orthoScale/);
  assert.throws(() => setOrthographicView(s, -1), /orthoScale/);
  console.log('  (orthoScale 0.5 -> zoom 2; orthoScale 2 -> zoom 0.5)');
});

// ===========================================================================
// 7. CAMERA VIEW
// ===========================================================================
check('104 muc 7: luu Camera View roi ve lai dung vi tri (sai so 0), chua luu thi loi', () => {
  const s = fresh();
  assert.throws(() => goToCameraView(s), /chưa lưu Camera View/);
  const moved = setLeftView(setPerspectiveView(s, 60).state).state;
  const saved = saveCameraView(moved, 'Goc lam viec');
  assert.equal(saved.saved, true);
  assert.equal(saved.name, 'Goc lam viec');
  approxVec(saved.camera.position, moved.camera.position, 0, 'camera da luu = camera hien tai');
  const elsewhere = setTopView(setOrthographicView(saved.state, 0.5).state).state;
  const back = goToCameraView(elsewhere);
  assert.equal(back.restored, true);
  assert.equal(back.maxErrorM, 0, 'sai so khoi phuc = 0');
  approxVec(back.after.position, moved.camera.position, 0, 've lai dung vi tri da luu');
  approxVec(back.after.target, moved.camera.target, 0, 've lai dung target');
  assert.equal(back.after.fovDeg, 60, 've lai dung FOV 60');
  assert.equal(back.state.viewDirection, 'camera');
  console.log(`  (luu tai left/FOV 60 -> di top/ortho -> ve lai: maxError ${back.maxErrorM} m)`);
});

// ===========================================================================
// 8-11. DISPLAY MODE
// ===========================================================================
check('104 muc 8: Wireframe dem dung 18 canh / 12 tam giac / 8 dinh cua hop', () => {
  const counts = countMeshEdges(CUBE_MESH);
  assert.equal(counts.vertexCount, 8);
  assert.equal(counts.triangleCount, 12);
  assert.equal(counts.edgeCount, 18, 'hop co 12 canh + 6 duong cheo mat = 18 canh duy nhat');
  const r = setWireframe(fresh(), CUBE_MESH);
  assert.equal(r.state.displayMode, 'wireframe');
  assert.equal(r.edgeCount, 18);
  assert.equal(r.triangleCount, 12);
  const noMesh = setWireframe(fresh());
  assert.equal(noMesh.edgeCount, 0, 'khong co mesh thi 0 canh nhung van doi mode');
  assert.throws(() => countMeshEdges({ positions: [[0, 0, 0]] }), /positions|chia hết/);
  console.log(`  (wireframe: ${r.edgeCount} canh, ${r.triangleCount} tam giac, ${r.vertexCount} dinh)`);
});

check('104 muc 9: Solid la che do mac dinh, toggle tu wireframe ve solid dung', () => {
  const w = setWireframe(fresh(), CUBE_MESH);
  assert.equal(w.state.displayMode, 'wireframe');
  const r = setSolid(w.state);
  assert.equal(r.state.displayMode, 'solid');
  assert.equal(r.isDefault, true);
  assert.equal(fresh().displayMode, 'solid');
});

check('104 muc 10: Material Preview dem dung 2 material (skin, cloth)', () => {
  const r = setMaterialPreview(fresh(), CUBE_MESH);
  assert.equal(r.state.displayMode, 'material');
  assert.equal(r.materialCount, 2);
  assert.deepEqual(r.materialNames, ['skin', 'cloth']);
  const empty = setMaterialPreview(fresh(), { positions: CUBE_MESH.positions });
  assert.equal(empty.materialCount, 0);
  console.log(`  (material: ${r.materialCount} — ${r.materialNames.join(', ')})`);
});

check('104 muc 11: Rendered Preview doi mode + FPS uoc tinh huu han > 0 (do that bang module 74)', () => {
  const est = estimateRenderedFps(CUBE_MESH);
  assert.ok(Number.isFinite(est.estimatedFps) && est.estimatedFps > 0, `FPS uoc tinh phai huu han > 0, nhan ${est.estimatedFps}`);
  assert.ok(est.measuredMs > 0, 'do that thoi gian render 1 sample');
  assert.equal(est.samplePixels, 32 * 18);
  assert.equal(est.previewPixels, 320 * 180);
  assert.equal(est.triangleCount, 12, 'scene tu mesh hop co 12 triangle');
  assert.ok(est.engine.includes('74'), 'ghi ro engine module 74');
  const r = setRenderedPreview(fresh(), CUBE_MESH);
  assert.equal(r.state.displayMode, 'rendered');
  assert.ok(Number.isFinite(r.estimatedFps) && r.estimatedFps > 0, 'setRenderedPreview tra FPS huu han > 0');
  // Hai lan do doc lap chi can cung bac do lon (thoi gian CPU dao dong), khong bang nhau tuyet doi.
  assert.ok(r.estimatedFps / est.estimatedFps > 0.1 && r.estimatedFps / est.estimatedFps < 10,
    `2 lan do FPS cung bac do lon: ${est.estimatedFps} vs ${r.estimatedFps}`);
  const noMesh = setRenderedPreview(fresh());
  assert.ok(noMesh.estimatedFps > 0 && Number.isFinite(noMesh.estimatedFps), 'khong mesh van uoc tinh duoc (box proxy)');
  console.log(`  (rendered: FPS uoc tinh ${r.estimatedFps} — do ${r.measuredMs} ms / ${r.samplePixels} px, ngoai suy len ${r.previewPixels} px)`);
});

// ===========================================================================
// 12-15. OVERLAY
// ===========================================================================
check('104 muc 12: Skeleton Overlay toggle dung, bat thi 5 xuong hien, tat thi rong', () => {
  const s = fresh();
  const on = toggleSkeletonOverlay(s, SKELETON);
  assert.equal(on.visible, true);
  assert.equal(on.state.overlays.skeleton, true);
  assert.equal(on.boneCount, 5);
  assert.equal(on.bones.length, 5);
  assert.deepEqual(on.bones.map((b) => b.name), ['hips', 'spine', 'arm_L', 'arm_R', 'leg_L']);
  approxVec(on.bones[0].pos, [0, 0.92, 0], 1e-9, 'vi tri hips');
  const off = toggleSkeletonOverlay(on.state, SKELETON);
  assert.equal(off.visible, false);
  assert.deepEqual(off.bones, []);
  const forced = toggleSkeletonOverlay(s, SKELETON, true);
  assert.equal(forced.visible, true);
});

check('104 muc 13: Weight Overlay tra mau dung theo weight (1 -> do, 0 -> xanh, 0.5 -> xanh la)', () => {
  const s = selectBone104(fresh(), 'arm_L');
  const on = toggleWeightPaintOverlay(s, WEIGHTS_DATA);
  assert.equal(on.visible, true);
  assert.equal(on.bone, 'arm_L');
  assert.equal(on.entries.length, 8);
  assert.equal(on.min, 0);
  assert.equal(on.max, 1);
  const byVi = Object.fromEntries(on.entries.map((e) => [e.vertexIndex, e]));
  assert.deepEqual(byVi[0].color, [1, 0, 0], 'weight 1 -> do [1,0,0]');
  assert.equal(byVi[0].weight, 1);
  assert.deepEqual(byVi[1].color, [0, 0, 1], 'weight 0 -> xanh duong [0,0,1]');
  assert.equal(byVi[1].weight, 0);
  assert.deepEqual(byVi[2].color, [0, 1, 0], 'weight 0.5 -> xanh la [0,1,0]');
  const off = toggleWeightPaintOverlay(on.state, WEIGHTS_DATA);
  assert.equal(off.visible, false);
  assert.deepEqual(off.entries, []);
  // Bat khi chua chon xuong -> loi ro rang, khong gia vo.
  assert.throws(() => toggleWeightPaintOverlay(fresh(), WEIGHTS_DATA), /chọn xương/);
  assert.throws(() => toggleWeightPaintOverlay(s, null), /data/);
  console.log(`  (weight arm_L: dinh 0 w=1 -> [1,0,0]; dinh 1 w=0 -> [0,0,1]; dinh 2 w=0.5 -> [0,1,0]; mean ${on.mean})`);
});

check('104 muc 14: Bone Names toggle dung danh sach ten + vi tri label', () => {
  const on = toggleBoneNames(fresh(), SKELETON);
  assert.equal(on.visible, true);
  assert.equal(on.labels.length, 5);
  assert.deepEqual(on.labels.map((l) => l.name), ['hips', 'spine', 'arm_L', 'arm_R', 'leg_L']);
  approxVec(on.labels[2].position, [-0.25, 1.35, 0], 1e-9, 'label arm_L dung vi tri khop');
  const off = toggleBoneNames(on.state, SKELETON);
  assert.equal(off.visible, false);
  assert.deepEqual(off.labels, []);
});

check('104 muc 15: Joint Markers dung vi tri khop, ban kinh 0.02 m', () => {
  const on = toggleJointMarkers(fresh(), SKELETON);
  assert.equal(on.visible, true);
  assert.equal(on.markerRadiusM, 0.02);
  assert.equal(on.markers.length, 5);
  assert.deepEqual(on.markers.map((m) => m.bone), ['hips', 'spine', 'arm_L', 'arm_R', 'leg_L']);
  approxVec(on.markers[0].position, [0, 0.92, 0], 1e-9, 'marker hips dung vi tri khop');
  assert.equal(on.markers[0].radiusM, 0.02);
  const off = toggleJointMarkers(on.state, SKELETON);
  assert.equal(off.visible, false);
  assert.deepEqual(off.markers, []);
});

// ===========================================================================
// 16-17. GRID + GIZMO
// ===========================================================================
check('104 muc 16: Grid toggle + o 0.5 m -> 42 duong; doi o 0.25 m -> 82 duong', () => {
  const s = fresh();
  assert.equal(gridLineCount(DEFAULT_GRID_104), 42, '10/0.5=20 o -> 21 duong/huong x 2 = 42');
  const off = toggleGrid(s);
  assert.equal(off.visible, false);
  assert.equal(off.lineCount, 0, 'tat grid thi 0 duong');
  const on = toggleGrid(off.state);
  assert.equal(on.visible, true);
  assert.equal(on.lineCount, 42);
  assert.equal(on.cellSizeM, 0.5);
  const small = setGridCellSize(s, 0.25);
  assert.equal(small.cellSizeM, 0.25);
  assert.equal(small.lineCount, 82, '10/0.25=40 o -> 41 duong/huong x 2 = 82');
  const big = setGridCellSize(s, 1);
  assert.equal(big.lineCount, 22, '10/1=10 o -> 11 duong/huong x 2 = 22');
  assert.throws(() => setGridCellSize(s, 0), /cellSizeM/);
  assert.throws(() => setGridCellSize(s, 20), /gridSizeM/);
  console.log(`  (grid: o 0.5 m -> 42 duong; o 0.25 m -> 82 duong; o 1 m -> 22 duong)`);
});

check('104 muc 17: Axis Gizmo toggle dung, goc bottom-left, 3 truc XYZ dung mau/huong', () => {
  const s = fresh();
  assert.equal(s.overlays.gizmo, true, 'gizmo mac dinh bat');
  const off = toggleAxisGizmo(s);
  assert.equal(off.visible, false);
  assert.deepEqual(off.axes, []);
  const on = toggleAxisGizmo(off.state);
  assert.equal(on.visible, true);
  assert.equal(on.corner, 'bottom-left');
  assert.equal(on.corner, GIZMO_CORNER_104);
  assert.equal(on.axes.length, 3);
  assert.deepEqual(on.axes, GIZMO_AXES_104);
  assert.deepEqual(on.axes.map((a) => a.axis), ['X', 'Y', 'Z']);
  approxVec(on.axes[0].direction, [1, 0, 0], 0, 'truc X');
  approxVec(on.axes[1].direction, [0, 1, 0], 0, 'truc Y');
  approxVec(on.axes[2].direction, [0, 0, 1], 0, 'truc Z');
});

// ===========================================================================
// RESET / PRESET / GETVIEWSTATE / RUNALL
// ===========================================================================
check('104 resetView: ve dung camera mac dinh (vi tri + FOV + front), giu display/overlay', () => {
  const moved = setRenderedPreview(
    toggleSkeletonOverlay(setTopView(setOrthographicView(fresh(), 0.5).state).state, SKELETON).state,
    CUBE_MESH,
  ).state;
  const r = resetView(moved);
  approxVec(r.after.position, DEFAULT_CAMERA_104.position, 0, 'reset dung pos mac dinh');
  approxVec(r.after.target, DEFAULT_CAMERA_104.target, 0, 'reset dung target');
  assert.equal(r.after.fovDeg, 45);
  assert.equal(r.after.projection, 'perspective');
  assert.equal(r.state.viewDirection, 'front');
  assert.equal(r.state.displayMode, 'rendered', 'reset khong doi display mode');
  assert.equal(r.state.overlays.skeleton, true, 'reset khong doi overlay');
  assert.notDeepEqual(r.before.position, r.after.position, 'truoc/sau khac nhau that');
  console.log(`  (truoc [${r.before.position.join(', ')}] -> sau [${r.after.position.join(', ')}])`);
});

check('104 preset: serialize/parse round-trip 100%, apply dung, JSON sai thi loi', () => {
  const s = setWireframe(
    toggleBoneNames(setLeftView(setOrthographicView(fresh(), 0.5).state).state, SKELETON).state,
    CUBE_MESH,
  ).state;
  const rt = viewPresetRoundTrip(s, 'Lam viec trai');
  assert.equal(rt.identical, true, 'round-trip phai khop 100%');
  assert.equal(rt.parsed.name, 'Lam viec trai');
  assert.equal(rt.parsed.kind, 'viewport-views-preset');
  const { state: applied } = applyViewPreset(fresh(), rt.parsed);
  assert.deepEqual(applied.camera, s.camera);
  assert.equal(applied.viewDirection, 'left');
  assert.equal(applied.displayMode, 'wireframe');
  assert.equal(applied.overlays.boneNames, true);
  assert.equal(applied.grid.cellSizeM, 0.5);
  const json = serializeViewPreset(createViewPreset(s, 'X'));
  const parsed = parseViewPreset(json);
  assert.equal(JSON.stringify(parsed), json, 'parse(serialize(x)) == x');
  assert.throws(() => parseViewPreset('{khong phai json'), /JSON không hợp lệ/);
  assert.throws(() => parseViewPreset('{"kind":"sai"}'), /không phải preset/);
  assert.throws(() => serializeViewPreset({ name: 'sai' }), /không hợp lệ/);
  console.log(`  (preset 'Lam viec trai': JSON ${json.length} ky tu, round-trip identical=true)`);
});

check('104 getViewState: bao dung hang dang sang (left + wireframe + skeleton + grid + gizmo)', () => {
  const s = setWireframe(
    toggleSkeletonOverlay(setLeftView(fresh()).state, SKELETON).state,
    CUBE_MESH,
  ).state;
  const v = getViewState(s);
  assert.equal(v.viewDirection, 'left');
  assert.equal(v.displayMode, 'wireframe');
  assert.equal(v.projection, 'perspective');
  assert.deepEqual(v.activeItems, ['left', 'perspective', 'wireframe', 'skeleton', 'grid', 'gizmo']);
  assert.ok(v.activeNames.includes('Left View'));
  assert.ok(v.activeNames.includes('Wireframe'));
  assert.ok(!v.activeItems.includes('solid'), 'solid khong sang khi dang wireframe');
  assert.ok(!v.activeItems.includes('right'), 'right khong sang khi dang left');
  const def = getViewState(fresh());
  assert.deepEqual(def.activeItems, ['perspective', 'solid', 'grid', 'gizmo']);
  assert.equal(def.savedCameraViewName, null);
  const withCam = getViewState(goToCameraView(setLeftView(saveCameraView(fresh(), 'A').state).state).state);
  assert.ok(withCam.activeItems.includes('camera'), 'camera sang sau khi ve Camera View');
  assert.equal(withCam.savedCameraViewName, 'A');
  console.log(`  (dang sang: ${v.activeNames.join(' | ')})`);
});

check('104 runAllViewportViews: 17/17 pass, bang du 17 hang, state cuoi hop le', () => {
  const r = runAllViewportViews(fresh(), FIXTURES);
  assert.equal(r.total, 17);
  assert.equal(r.passed, 17, `chi ${r.passed}/17 pass: ${JSON.stringify(r.rows.filter((x) => x.status !== 'pass'))}`);
  assert.equal(r.failed, 0);
  assert.equal(r.summary, '17/17 mục pass');
  assert.deepEqual(r.rows.map((x) => x.num), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17]);
  for (const row of r.rows) assert.ok(row.detail.length > 0, `hang ${row.id} phai co detail do duoc`);
  // Trang thai cuoi: grid + gizmo bi toggle 1 lan tu mac dinh bat -> tat; cac overlay khac bat.
  const v = r.viewState;
  assert.ok(v.activeItems.includes('skeleton'));
  assert.ok(v.activeItems.includes('weight'));
  assert.ok(v.activeItems.includes('boneNames'));
  assert.ok(v.activeItems.includes('jointMarkers'));
  assert.ok(!v.activeItems.includes('grid'), 'grid bi toggle tat trong run-all');
  assert.ok(!v.activeItems.includes('gizmo'), 'gizmo bi toggle tat trong run-all');
  assert.equal(v.displayMode, 'rendered', 'muc cuoi cung doi display la rendered');
  console.log(`  (${r.summary}; cuoi: display=${v.displayMode}, sang: ${v.activeNames.join(', ')})`);
  for (const row of r.rows) console.log(`    ${String(row.num).padStart(2, '0')}. ${row.name}: ${row.detail}`);
});

check('104 khong mutate: moi op tra state moi, state goc giu nguyen', () => {
  const s = fresh();
  const before = JSON.stringify(s);
  setLeftView(s);
  setTopView(s);
  setOrthographicView(s, 0.5);
  setWireframe(s, CUBE_MESH);
  toggleSkeletonOverlay(s, SKELETON);
  toggleGrid(s);
  setGridCellSize(s, 0.25);
  resetView(s);
  assert.equal(JSON.stringify(s), before, 'state goc khong doi sau 9 op');
  const saved = saveCameraView(s, 'A');
  assert.equal(s.savedCameraView, null, 'save khong mutate state goc');
  assert.notEqual(saved.state, s);
});

// ===========================================================================
console.log('');
console.log(`TEST 104-viewport-views: ${pass} passed, ${fail} failed (total ${pass + fail})`);
if (fail > 0) {
  console.log('FAILURES:');
  for (const name of failures) console.log(`  - ${name}`);
  process.exit(1);
}
