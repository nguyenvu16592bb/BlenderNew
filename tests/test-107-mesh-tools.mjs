// tests/test-107-mesh-tools.mjs — RIGA 2.4 CỬA SỔ MESH TOOLS (module 107)
// Node-only, không browser, không three. Chạy: node tests/test-107-mesh-tools.mjs
// Exit 1 khi có FAIL. Đo thật trên fixture tổng hợp: hộp 1×1×1 m + mesh cố
// tình lỗi (đỉnh trùng, mặt 0 diện tích, đỉnh mồ côi, normal ngược, lỗ,
// UV chồng, UV ngoài biên, non-manifold) + mặt phẳng UV.
import assert from 'node:assert/strict';

import {
  MESH_TOOLS_WINDOW, CLEAN_ALL_STEPS,
  normalizeMesh, cloneMesh, triangulateFaces, edgeCounts,
  listMeshes, measureBoundingBox, getMeshDetail, setMeshVisible,
  toggleMeshVisible, setAllMeshesVisible,
  mergeDuplicateVertices, removeDegenerateFaces, removeOrphanVertices,
  recalculateNormals, findBoundaryLoops, fillHoles,
  splitMeshByMaterial, splitMeshByConnectedComponents, splitMeshByRegion,
  splitSelectedFaces, mergeMeshes,
  decimateMesh, faceNormals, measureNormalAngle, setShading, optimizeUVs,
  countUVIslands, checkManifold,
  measureSurfaceArea, measureVolume, estimateThickness, checkSymmetry,
  checkClosed, hausdorffDistance,
  getUVMap, flipUV, rotateUV, scaleUV, checkUVOverlap, checkUVOutOfBounds,
  textureBytes, listMaterials, measureTextures, assignMaterial,
  toggleTexture, setMaterialName,
  cleanAllMesh, exportMeshReport, runAllMeshTools,
} from '../js/riga2/107-mesh-tools.js';

let pass = 0, fail = 0;
const failures = [];
function check(name, fn) {
  try { fn(); pass++; console.log(`PASS ${name}`); }
  catch (e) { fail++; failures.push(name); console.log(`FAIL ${name} — ${e.message}`); }
}
const approx = (a, b, tol, label) => {
  assert.ok(Math.abs(a - b) <= tol, `${label}: ${a} != ${b} (tol ${tol})`);
};

// ===========================================================================
// Fixture: hộp 1×1×1 m (8 đỉnh, 12 tam giác, winding hướng ra ngoài) + UV.
// ===========================================================================
const BOX_VERTS = [
  [-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5],
  [-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5],
];
const BOX_FACES = [
  [0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7],
  [0, 1, 5], [0, 5, 4], [3, 7, 6], [3, 6, 2],
  [0, 4, 7], [0, 7, 3], [1, 2, 6], [1, 6, 5],
];
const BOX_UVS = BOX_VERTS.map(([x, y]) => [x + 0.5, y + 0.5]);
const box = { name: 'box', vertices: BOX_VERTS, faces: BOX_FACES, uvs: BOX_UVS };

// Mesh cố tình lỗi: hộp + 2 đỉnh trùng (8, 9) + 1 đỉnh mồ côi (10) + 2 mặt
// 0 diện tích + 1 mặt lật ngược (mặt 4) + 1 lỗ (bỏ mặt 11).
// 11 đỉnh, 13 mặt.
const FAULTY_VERTS = [...BOX_VERTS, [...BOX_VERTS[0]], [...BOX_VERTS[1]], [2, 2, 2]];
const FAULTY_FACES = [
  [8, 2, 1], [0, 3, 2], [4, 9, 6], [4, 6, 7],
  [5, 1, 0], [0, 5, 4], [3, 7, 6], [3, 6, 2],
  [0, 4, 7], [0, 7, 3], [1, 2, 6],
  [0, 0, 1], [2, 2, 2],
];
const faulty = { name: 'faulty', vertices: FAULTY_VERTS, faces: FAULTY_FACES };

// Mặt phẳng UV: 2 tam giác phủ kín [0,1]^2.
const plane = {
  name: 'plane',
  vertices: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]],
  faces: [[0, 1, 2], [0, 2, 3]],
  uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
};
// 2 tam giác UV giống hệt nhau (chồng 100% diện tích tam giác).
const uvOverlapMesh = {
  name: 'uvOverlap',
  vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [3, 0, 0], [4, 0, 0], [3, 1, 0]],
  faces: [[0, 1, 2], [3, 4, 5]],
  uvs: [[0, 0], [1, 0], [0, 1], [0, 0], [1, 0], [0, 1]],
};
// Tam giác UV lẻ để đo lật/xoay/scale tọa độ.
const uvTri = {
  name: 'uvTri',
  vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]],
  faces: [[0, 1, 2]],
  uvs: [[0, 0], [0.25, 0.5], [1, 1]],
};
// Hộp có material + texture (đo dung lượng).
const MATS = [
  { name: 'da', textures: [{ name: 'da_diff', width: 1024, height: 1024, channels: 4 }] },
  { name: 'vai', textures: [
    { name: 'vai_diff', width: 512, height: 512, channels: 3 },
    { name: 'vai_nrm', width: 512, height: 512, channels: 3 },
  ] },
];
const matBox = {
  name: 'matBox', vertices: BOX_VERTS, faces: BOX_FACES, uvs: BOX_UVS,
  materials: MATS,
  faceMaterials: [...Array(6).fill(0), ...Array(6).fill(1)],
};

// ===========================================================================
// Chuan hoa + xem mesh (nhom 1)
// ===========================================================================
check('107 chuan hoa: dang {positions, indices} ve dung dang {vertices, faces}', () => {
  const m = normalizeMesh({ positions: BOX_VERTS, indices: BOX_FACES.flat() });
  assert.equal(m.vertices.length, 8);
  assert.equal(m.faces.length, 12);
  assert.deepEqual(m.faces[0], [0, 2, 1]);
  assert.equal(m.visible, true);
  assert.equal(m.uvs, null);
  assert.throws(() => normalizeMesh({ vertices: [] }), /khac rong/);
  assert.throws(() => normalizeMesh({ vertices: [[0, 0, 0]], faces: [[0, 1, 2]] }), /vuot ngoai/);
  assert.throws(() => normalizeMesh({ vertices: BOX_VERTS, faces: [[0, 1]] }), /chi so dinh/);
  assert.throws(() => normalizeMesh({ vertices: BOX_VERTS, faces: BOX_FACES, uvs: [[0, 0]] }), /dai bang so dinh/);
  const tris = triangulateFaces([[0, 1, 2, 3]]);
  assert.deepEqual(tris, [[0, 1, 2], [0, 2, 3]]);
  assert.equal(edgeCounts(box).size, 18, 'hop co 18 canh (12 canh + 6 duong cheo)');
});
check('107 listMeshes: 2 mesh, dung ten/dinh/mat/UV/material/visible', () => {
  const list = listMeshes([box, matBox]);
  assert.equal(list.length, 2);
  assert.deepEqual(
    list.map((x) => [x.name, x.vertexCount, x.faceCount, x.uvCount, x.materialCount, x.visible]),
    [['box', 8, 12, 8, 0, true], ['matBox', 8, 12, 8, 2, true]],
  );
  assert.deepEqual(list[1].materials, ['da', 'vai']);
  const bad = listMeshes([{ name: 'hong', vertices: [] }]);
  assert.equal(bad[0].error.length > 0, true, 'mesh loi ghi error, khong throw');
  assert.throws(() => listMeshes('khong phai scene'), /array mesh/);
});
check('107 bbox hop 1m: size [1,1,1], tam [0,0,0], duong cheo sqrt(3)', () => {
  const b = measureBoundingBox(box);
  assert.deepEqual(b.size, [1, 1, 1]);
  assert.deepEqual(b.center, [0, 0, 0]);
  approx(b.diagonalM, Math.sqrt(3), 1e-6, 'duong cheo');
  assert.equal(b.volumeM3, 1);
  assert.deepEqual(b.min, [-0.5, -0.5, -0.5]);
  assert.deepEqual(b.max, [0.5, 0.5, 0.5]);
});
check('107 chi tiet hop: 8 dinh/12 mat, dien tich 60000 cm2, the tich 1000000 cm3, kin, canh TB 1138,071 mm', () => {
  const d = getMeshDetail(box);
  assert.equal(d.vertexCount, 8);
  assert.equal(d.faceCount, 12);
  assert.equal(d.triangleCount, 12);
  assert.equal(d.surfaceAreaCm2, 60000);
  assert.equal(d.volumeCm3, 1000000);
  assert.equal(d.closed, true);
  assert.equal(d.watertight, true);
  assert.equal(d.boundaryEdges, 0);
  assert.equal(d.nonManifoldEdges, 0);
  approx(d.meanEdgeLengthMm, 1138.071, 0.01, 'canh TB (12x1m + 6xsqrt2 m)/18');
  assert.equal(d.edgeCount, 18);
});
check('107 an/hien: set false -> false, toggle -> true, setAll false -> 2 mesh an', () => {
  const hidden = setMeshVisible([box, matBox], 'box', false);
  assert.equal(hidden.found, true);
  assert.equal(hidden.scene[0].visible, false);
  assert.equal(hidden.scene[1].visible, true);
  assert.equal(listMeshes([box])[0].visible, true, 'khong mutate scene goc');
  const toggled = toggleMeshVisible(hidden.scene, 'box');
  assert.equal(toggled.scene[0].visible, true);
  const missing = setMeshVisible([box], 'khong-co', false);
  assert.equal(missing.found, false);
  const allHidden = setAllMeshesVisible([box, matBox], false);
  assert.equal(allHidden.count, 2);
  assert.ok(allHidden.scene.every((m) => m.visible === false));
});

// ===========================================================================
// Don mesh (nhom 2)
// ===========================================================================
check('107 gop dinh trung: faulty 11 -> 9 dinh, xoa dung 2 dinh [8,9], mapping dung', () => {
  const r = mergeDuplicateVertices(faulty, 1e-4);
  assert.equal(r.beforeVertices, 11);
  assert.equal(r.afterVertices, 9);
  assert.equal(r.removed, 2);
  assert.deepEqual(r.removedIndices, [8, 9]);
  assert.equal(r.mapping[8], 0, 'dinh trung 8 -> 0');
  assert.equal(r.mapping[9], 1, 'dinh trung 9 -> 1');
  assert.equal(r.mapping[10], 8, 'dinh mo coi 10 doi thanh 8');
  assert.equal(r.mesh.faces[0][0], 0, 'mat 0 da doi ve dinh 0');
  assert.equal(faulty.vertices.length, 11, 'khong mutate input');
  assert.throws(() => mergeDuplicateVertices(box, 0), /thresholdM/);
  const none = mergeDuplicateVertices(box, 1e-4);
  assert.equal(none.removed, 0, 'hop sach khong co dinh trung');
});
check('107 xoa mat 0 dien tich: faulty 13 -> 11 mat, xoa dung 2 mat [11,12]', () => {
  const r = removeDegenerateFaces(faulty);
  assert.equal(r.beforeFaces, 13);
  assert.equal(r.afterFaces, 11);
  assert.equal(r.removed, 2);
  assert.deepEqual(r.removedFaces.map((x) => x.face), [11, 12]);
  assert.ok(r.removedFaces.every((x) => x.reason.includes('dinh lap')), 'ly do: dinh lap');
  assert.equal(removeDegenerateFaces(box).removed, 0, 'hop sach khong co mat loi');
});
check('107 xoa dinh mo coi: faulty 11 -> 10 dinh, xoa dung dinh [10]', () => {
  const r = removeOrphanVertices(faulty);
  assert.equal(r.beforeVertices, 11);
  assert.equal(r.afterVertices, 10);
  assert.equal(r.removed, 1);
  assert.deepEqual(r.removedIndices, [10]);
  assert.equal(removeOrphanVertices(box).removed, 0, 'hop sach khong co dinh mo coi');
});
check('107 sua normal nguoc: faulty lat dung 1 mat [4], mat con lai khong doi', () => {
  const r = recalculateNormals(faulty);
  assert.equal(r.flippedCount, 1);
  assert.deepEqual(r.flippedFaces, [4]);
  assert.equal(r.totalFaces, 13);
  assert.deepEqual(r.mesh.faces[4], [0, 1, 5], 'mat 4 lat ve winding huong ra ngoai');
  assert.deepEqual(r.mesh.faces[0], [8, 2, 1], 'mat khac khong doi');
  assert.equal(r.normals.length, 13);
  assert.equal(recalculateNormals(box).flippedCount, 0, 'hop sach khong co normal nguoc');
});
check('107 lap lo: faulty co dung 1 lo KIN (vong 5 canh — duong bien vong qua dinh trung), lap them 3 mat fan', () => {
  const loops = findBoundaryLoops(faulty);
  assert.equal(loops.length, 1, 'chi 1 vong kin; chuoi treo qua dinh trung 8/9 da bi tia');
  assert.equal(loops[0].edgeCount, 5);
  const r = fillHoles(faulty);
  assert.equal(r.holesFound, 1);
  assert.equal(r.holesFilled, 1);
  assert.equal(r.facesAdded, 3, 'fan 5-gon = 3 tam giac');
  assert.deepEqual(r.holeSizes, [5]);
  assert.equal(r.beforeFaces, 13);
  assert.equal(r.afterFaces, 16);
  assert.equal(fillHoles(box).holesFilled, 0, 'hop kin khong co lo');
});
check('107 lap lo don gian: hop mat 1 mat tam giac -> 1 lo 3 canh, lap dung mat [1,6,5]', () => {
  const holed = { ...cloneMesh(box), faces: BOX_FACES.slice(0, 11) };
  const loops = findBoundaryLoops(holed);
  assert.equal(loops.length, 1);
  assert.equal(loops[0].edgeCount, 3);
  const r = fillHoles(holed);
  assert.equal(r.holesFilled, 1);
  assert.equal(r.facesAdded, 1);
  assert.equal(r.afterFaces, 12);
  assert.deepEqual([...r.mesh.faces[11]].sort((a, b) => a - b), [1, 5, 6], 'mat lap dung 3 dinh cua mat 11 da mat (xoay vong [1,6,5] — cung winding)');
  assert.equal(checkClosed(r.mesh).watertight, true, 'lap xong kin tro lai');
});

// ===========================================================================
// Tach / gop mesh (nhom 3)
// ===========================================================================
check('107 tach theo vat lieu: matBox 1 -> 2 mesh, moi mesh 6 mat / 8 dinh', () => {
  const r = splitMeshByMaterial(matBox);
  assert.equal(r.beforeMeshes, 1);
  assert.equal(r.afterMeshes, 2);
  assert.deepEqual(r.parts.map((p) => [p.material, p.faceCount, p.vertexCount]), [['da', 6, 8], ['vai', 6, 8]]);
  assert.equal(r.meshes[0].faces.length, 6);
  assert.equal(r.meshes[0].name, 'matBox_da');
});
check('107 tach theo vung lien thong: 2 hop roi nhau -> 2 mesh, moi mesh 12 mat', () => {
  const moved = cloneMesh(box);
  moved.vertices = moved.vertices.map(([x, y, z]) => [x + 3, y, z]);
  moved.name = 'box2';
  const merged = mergeMeshes([box, moved]);
  assert.equal(merged.meshCount, 2);
  assert.equal(merged.vertexCount, 16);
  assert.equal(merged.faceCount, 24);
  const r = splitMeshByConnectedComponents(merged.mesh);
  assert.equal(r.afterMeshes, 2);
  assert.deepEqual(r.parts.map((p) => p.faceCount), [12, 12]);
  assert.deepEqual(r.parts.map((p) => p.vertexCount), [8, 8]);
  const single = splitMeshByConnectedComponents(box);
  assert.equal(single.afterMeshes, 1, 'hop lien 1 khoi chi tach ra 1 mesh');
});
check('107 tach theo vung chon: ham vung x<0 / x>=0 -> 2 vung, 6 + 6 mat', () => {
  const r = splitMeshByRegion(box, (center) => (center[0] < 0 ? 'left' : 'right'));
  assert.equal(r.afterMeshes, 2);
  assert.deepEqual(r.parts.map((p) => p.faceCount).sort((a, b) => a - b), [6, 6]);
  assert.throws(() => splitMeshByRegion(box, 'khong phai ham'), /regionFn/);
});
check('107 tach mat da chon: chon [0,1] -> mesh rieng 2 mat, con lai 10 mat', () => {
  const r = splitSelectedFaces(box, [0, 1]);
  assert.equal(r.selectedFaceCount, 2);
  assert.equal(r.remainingFaceCount, 10);
  assert.equal(r.selected.faces.length, 2);
  assert.equal(r.remaining.faces.length, 10);
  assert.equal(r.selected.vertices.length + r.remaining.vertices.length >= 8, true);
  assert.throws(() => splitSelectedFaces(box, []), /khong co mat/);
  assert.throws(() => splitSelectedFaces(box, [99]), /khong co mat/);
});
check('107 gop mesh: 2 hop -> 1 mesh 16 dinh / 24 mat, nguon ghi dung', () => {
  const moved = cloneMesh(box);
  moved.vertices = moved.vertices.map(([x, y, z]) => [x + 3, y, z]);
  moved.name = 'box2';
  const r = mergeMeshes([box, moved]);
  assert.equal(r.meshCount, 2);
  assert.equal(r.vertexCount, 16);
  assert.equal(r.faceCount, 24);
  assert.deepEqual(r.sources, [
    { name: 'box', vertices: 8, faces: 12 },
    { name: 'box2', vertices: 8, faces: 12 },
  ]);
  assert.throws(() => mergeMeshes([]), /khac rong/);
  // Gop lai 2 nua da tach theo vat lieu -> dung 12 mat.
  const halves = splitMeshByMaterial(matBox).meshes;
  const back = mergeMeshes(halves);
  assert.equal(back.faceCount, 12);
  assert.equal(back.vertexCount, 16);
});

// ===========================================================================
// Toi uu mesh (nhom 4)
// ===========================================================================
check('107 decimate 50%: hop 12 -> 6 mat, keptRatio 0,5, sai so max 333,333 mm (tam mat -z)', () => {
  const r = decimateMesh(box, 0.5);
  assert.equal(r.beforeFaces, 12);
  assert.equal(r.afterFaces, 6);
  assert.equal(r.targetFaces, 6);
  assert.equal(r.removedFaces, 6);
  assert.equal(r.keptRatio, 0.5);
  approx(r.shapeErrorMm.max, 333.333, 0.01, 'sai so max (tam mat bi xoa cach be mat con lai 1/3 m)');
  assert.ok(r.shapeErrorMm.mean > 0, 'sai so TB > 0');
  assert.equal(r.shapeErrorSamples, 8 + 12, 'mau = 8 dinh + 12 tam mat');
  const full = decimateMesh(box, 1);
  assert.equal(full.afterFaces, 12);
  assert.equal(full.shapeErrorMm.max, 0, 'giu 100% thi sai so 0');
  assert.throws(() => decimateMesh(box, 0), /keepRatio/);
  assert.throws(() => decimateMesh(box, 1.5), /keepRatio/);
});
check('107 shading: smooth hop goc TB dinh-mat 51,968 do; flat = 0 do; dihedral TB 60 do / max 90 do', () => {
  const smooth = setShading(box, 'smooth');
  assert.equal(smooth.mode, 'smooth');
  assert.equal(smooth.normals.length, 8);
  // Tinh tay: duong cheo chia moi mat thanh 2 tam giac — 2 dinh nam tren
  // duong cheo ca 3 mat (6 tam giac, goc 54,736 do) + 6 dinh con lai
  // (4 tam giac, trong so (2,1,1), goc TB 50,585 do):
  // (2*6*54,736 + 6*4*50,585)/36 = 51,968 do.
  approx(smooth.meanVertexFaceAngleDeg, 51.968, 0.01, 'goc TB dinh-mat (trong so duong cheo)');
  const flat = setShading(box, 'flat');
  assert.equal(flat.meanVertexFaceAngleDeg, 0);
  const d = measureNormalAngle(box);
  assert.equal(d.pairCount, 18);
  approx(d.meanDeg, 60, 0.001, 'dihedral TB (12 canh 90 do + 6 duong cheo 0 do)/18');
  approx(d.maxDeg, 90, 0.001, 'dihedral max');
  assert.throws(() => setShading(box, 'x'), /smooth.*flat/);
});
check('107 toi uu UV: mat phang phu kin [0,1]^2 -> dung 100%, 1 dao, bbox [1,1]', () => {
  const r = optimizeUVs(plane);
  assert.equal(r.hasUVs, true);
  assert.equal(r.uvAreaUsed, 1);
  assert.equal(r.usedPercent, 100);
  assert.equal(r.unusedPercent, 0);
  assert.equal(r.islandCount, 1);
  assert.deepEqual(r.bboxUV.size, [1, 1]);
  assert.equal(countUVIslands(plane), 1);
  const noUV = optimizeUVs({ name: 'x', vertices: BOX_VERTS, faces: BOX_FACES });
  assert.equal(noUV.hasUVs, false);
  assert.equal(noUV.usedPercent, 0);
});
check('107 kiem manifold: hop manifold + watertight; them 1 mat chung canh -> 2 canh non-manifold', () => {
  const ok = checkManifold(box);
  assert.equal(ok.manifold, true);
  assert.equal(ok.watertight, true);
  assert.equal(ok.boundaryEdges, 0);
  assert.equal(ok.nonManifoldEdges, 0);
  assert.equal(ok.edgeCount, 18);
  const bad = { ...cloneMesh(box), faces: [...BOX_FACES, [0, 1, 4]] };
  const r = checkManifold(bad);
  assert.equal(r.manifold, false);
  assert.equal(r.nonManifoldEdges, 2, 'canh (0,1) va (0,4) deu dung 3 lan');
  assert.deepEqual(
    r.nonManifoldEdgeList.map((e) => [e.a, e.b, e.count]),
    [[0, 1, 3], [0, 4, 3]],
  );
  assert.equal(r.watertight, false);
});

// ===========================================================================
// Do mesh (nhom 5)
// ===========================================================================
check('107 the tich / dien tich hop: 1000000 cm3 / 60000 cm2 (tinh tay)', () => {
  const v = measureVolume(box);
  assert.equal(v.volumeCm3, 1000000);
  assert.equal(v.volumeM3, 1);
  assert.equal(v.triangleCount, 12);
  const a = measureSurfaceArea(box);
  assert.equal(a.surfaceAreaCm2, 60000);
  assert.equal(a.surfaceAreaM2, 6);
});
check('107 do day uoc tinh hop: 2*V/A = 333,333 mm, canh bbox nho nhat 1000 mm', () => {
  const t = estimateThickness(box);
  approx(t.thicknessMm, 333.333, 0.001, '2*1/6 m');
  assert.equal(t.minBboxMm, 1000);
  assert.equal(t.volumeCm3, 1000000);
  assert.equal(t.surfaceAreaCm2, 60000);
});
check('107 doi xung: hop doi xung X tuyet doi (score 1, sai so 0); lech 1 dinh 20 mm -> score 0,75', () => {
  const s = checkSymmetry(box, { plane: 'x' });
  assert.equal(s.score, 1);
  assert.equal(s.meanErrorMm, 0);
  assert.equal(s.maxErrorMm, 0);
  assert.equal(s.matchedCount, 8);
  assert.equal(s.symmetric, true);
  const moved = cloneMesh(box);
  moved.vertices[0][0] += 0.02;
  const s2 = checkSymmetry(moved, { plane: 'x' });
  // Lech 1 dinh pha ca 2 phia: dinh 0 guong sai + dinh 1 guong ve cho dinh 0
  // da dich -> 6/8 dinh khop, sai so TB = (20+20)/8 = 5 mm.
  assert.equal(s2.score, 0.75, '6/8 dinh khop');
  approx(s2.meanErrorMm, 5, 0.001, 'sai so TB = 40/8 mm');
  approx(s2.maxErrorMm, 20, 0.001, 'sai so max 20 mm');
  assert.equal(s2.symmetric, false);
  assert.throws(() => checkSymmetry(box, { plane: 'w' }), /plane/);
});
check('107 kin/khong kin: hop kin + watertight; faulty ho 1 lo + 2 mat suy bien', () => {
  const c = checkClosed(box);
  assert.equal(c.closed, true);
  assert.equal(c.watertight, true);
  assert.equal(c.holeCount, 0);
  assert.equal(c.degenerateFaces, 0);
  const f = checkClosed(faulty);
  assert.equal(f.closed, false);
  assert.equal(f.watertight, false);
  assert.equal(f.holeCount, 1);
  assert.equal(f.boundaryEdges, 9, '9 canh bien: 5 canh vong lo + 4 canh seam do dinh trung/mat suy bien');
  assert.equal(f.degenerateFaces, 2);
});
check('107 Hausdorff: hop vs chinh no = 0; hop dich 10 mm -> max 10 mm / TB 4 mm', () => {
  const self = hausdorffDistance(box, box);
  assert.equal(self.maxMm, 0);
  assert.equal(self.meanMm, 0);
  const moved = cloneMesh(box);
  moved.vertices = moved.vertices.map(([x, y, z]) => [x + 0.01, y, z]);
  const r = hausdorffDistance(box, moved);
  approx(r.maxMm, 10, 0.01, 'dich 10 mm thi lech max 10 mm');
  // TB = 4 mm (tinh tay): 8 dinh co 4 dinh nam tren mat song song truc dich
  // (cach 0) + 4 dinh cach 10 mm; 12 tam mat co 8 tam song song (cach 0) +
  // 4 tam vuong goc (cach 10 mm) -> (4*10 + 4*10)/20 = 4 mm moi chieu.
  approx(r.meanMm, 4, 0.01, 'lech TB 4 mm');
  approx(r.maxAtoBMm, 10, 0.01, 'A->B');
  approx(r.maxBtoAMm, 10, 0.01, 'B->A');
  assert.equal(r.sampleCount, 40, 'mau = (8 dinh + 12 tam) x 2 chieu');
});

// ===========================================================================
// Sua UV (nhom 6)
// ===========================================================================
check('107 xem UV map: mat phang 4 UV, bbox [1,1], 1 dao, dung 100%', () => {
  const r = getUVMap(plane);
  assert.equal(r.hasUVs, true);
  assert.equal(r.count, 4);
  assert.deepEqual(r.bboxUV.size, [1, 1]);
  assert.equal(r.islandCount, 1);
  assert.equal(r.usedPercent, 100);
  assert.deepEqual(r.uvs[0], [0, 0]);
  const noUV = getUVMap({ name: 'x', vertices: BOX_VERTS, faces: BOX_FACES });
  assert.equal(noUV.hasUVs, false);
});
check('107 lat UV: lat U [0,25, 0,5] -> [0,75, 0,5]; lat V [0,0] -> [0,1]', () => {
  const fu = flipUV(uvTri, 'u');
  assert.deepEqual(fu.mesh.uvs[1], [0.75, 0.5]);
  assert.deepEqual(fu.mesh.uvs[0], [1, 0]);
  assert.deepEqual(uvTri.uvs[1], [0.25, 0.5], 'khong mutate input');
  const fv = flipUV(uvTri, 'v');
  assert.deepEqual(fv.mesh.uvs[0], [0, 1]);
  assert.deepEqual(fv.mesh.uvs[2], [1, 0]);
  assert.throws(() => flipUV(uvTri, 'w'), /axis/);
  assert.throws(() => flipUV({ name: 'x', vertices: BOX_VERTS, faces: BOX_FACES }, 'u'), /khong co UV/);
});
check('107 xoay/scale UV: xoay 90 do [0,0]->[1,0], [1,1]->[0,1]; scale 2x [0,25, 0,5]->[0,5, 1]', () => {
  const r = rotateUV(uvTri, 90);
  assert.deepEqual(r.mesh.uvs[0], [1, 0]);
  assert.deepEqual(r.mesh.uvs[2], [0, 1]);
  approx(r.mesh.uvs[1][0], 0.5, 1e-9, 'xoay [0,25, 0,5] u (du=-0,25 -> u=0,5)');
  approx(r.mesh.uvs[1][1], 0.25, 1e-9, 'xoay [0,25, 0,5] v (du=-0,25 -> v=0,25)');
  const s = scaleUV(uvTri, 2, 2);
  assert.deepEqual(s.mesh.uvs[1], [0.5, 1]);
  assert.deepEqual(s.mesh.uvs[0], [0, 0]);
  const s2 = scaleUV(uvTri, 2);
  assert.deepEqual(s2.mesh.uvs[2], [2, 2], 'sv mac dinh = su');
  assert.throws(() => scaleUV(uvTri, 0), /khac 0/);
});
check('107 UV chong lan: 2 tam giac UV giong het -> chong 50% (0,5/1,0), 1 cap', () => {
  const r = checkUVOverlap(uvOverlapMesh);
  assert.equal(r.hasUVs, true);
  assert.equal(r.overlapPercent, 50);
  assert.equal(r.overlappedArea, 0.5);
  assert.equal(r.totalArea, 1);
  assert.equal(r.pairCount, 1);
  assert.deepEqual(r.overlappingPairs.map((p) => [p.faceA, p.faceB]), [[0, 1]]);
  const clean = checkUVOverlap(plane);
  assert.equal(clean.overlapPercent, 0, '2 nua mat phang khong chong nhau');
  assert.equal(clean.pairCount, 0);
});
check('107 UV ngoai bien: 1 UV [1,5, -0,2] -> outCount 1, dung 87,5%', () => {
  const badUV = cloneMesh(box);
  badUV.uvs[3] = [1.5, -0.2];
  const r = checkUVOutOfBounds(badUV);
  assert.equal(r.outCount, 1);
  assert.deepEqual(r.outIndices, [3]);
  assert.deepEqual(r.outUVs, [{ index: 3, uv: [1.5, -0.2] }]);
  assert.equal(r.inBoundsPercent, 87.5);
  assert.equal(r.minU, 0);
  assert.equal(r.maxU, 1.5);
  assert.equal(r.minV, -0.2);
  assert.equal(r.maxV, 1);
  const clean = checkUVOutOfBounds(box);
  assert.equal(clean.outCount, 0);
  assert.equal(clean.inBoundsPercent, 100);
});

// ===========================================================================
// Material & texture (nhom 7)
// ===========================================================================
check('107 liet ke material: da 6 mat/1 texture 4194304 B; vai 6 mat/2 texture 1572864 B', () => {
  assert.equal(textureBytes({ width: 1024, height: 1024, channels: 4 }), 4194304);
  assert.equal(textureBytes({ width: 512, height: 512, channels: 3 }), 786432);
  const list = listMaterials(matBox);
  assert.equal(list.length, 2);
  assert.equal(list[0].name, 'da');
  assert.equal(list[0].faceCount, 6);
  assert.equal(list[0].textureCount, 1);
  assert.equal(list[0].estimatedBytes, 4194304);
  assert.equal(list[1].faceCount, 6);
  assert.equal(list[1].textureCount, 2);
  assert.equal(list[1].estimatedBytes, 1572864);
  assert.equal(listMaterials(box).length, 0, 'hop khong material -> danh sach rong');
});
check('107 do texture: 3 texture, tong 5767168 B = 5,5 MB', () => {
  const r = measureTextures(matBox);
  assert.equal(r.textureCount, 3);
  assert.equal(r.totalBytes, 5767168);
  assert.equal(r.totalBytesMB, 5.5);
  assert.equal(r.materialCount, 2);
  assert.deepEqual(r.textures.map((t) => t.name), ['da_diff', 'vai_diff', 'vai_nrm']);
});
check('107 doi material: doi het sang vai -> 6 mat doi; doi 1 mat -> 1 mat doi', () => {
  const all = assignMaterial(matBox, 'all', 'vai');
  assert.equal(all.changedFaces, 6);
  assert.ok(all.after.every((x) => x === 1));
  assert.equal(all.material, 'vai');
  assert.ok(matBox.faceMaterials.every((x, i) => x === (i < 6 ? 0 : 1)), 'khong mutate input');
  const one = assignMaterial(matBox, 0, 1);
  assert.equal(one.changedFaces, 1);
  assert.equal(one.after[0], 1);
  assert.equal(one.after[1], 0);
  const byIndex = assignMaterial(matBox, [6, 7], 0);
  assert.equal(byIndex.changedFaces, 2);
  assert.throws(() => assignMaterial(matBox, 'all', 'khong-co'), /khong co material/);
  assert.throws(() => assignMaterial(matBox, 99, 0), /vuot pham vi/);
});
check('107 bat/tat texture + doi ten material: tat da_diff -> enabled false; doi ten vai -> vai2', () => {
  const off = toggleTexture(matBox, 'da', 'da_diff', false);
  assert.equal(off.found, true);
  assert.equal(off.enabled, false);
  assert.equal(off.mesh.materials[0].textures[0].enabled, false);
  const on = toggleTexture(off.mesh, 0, 'da_diff', true);
  assert.equal(on.mesh.materials[0].textures[0].enabled, true);
  const missing = toggleTexture(matBox, 'da', 'khong-co', false);
  assert.equal(missing.found, false);
  const renamed = setMaterialName(matBox, 'vai', 'vai2');
  assert.equal(renamed.before, 'vai');
  assert.equal(renamed.after, 'vai2');
  assert.throws(() => setMaterialName(matBox, 'vai', 'da'), /da ton tai/);
  assert.throws(() => setMaterialName(matBox, 'vai', ''), /khac rong/);
});

// ===========================================================================
// Don het 1 lan + bao cao + chay het (nhom 8)
// ===========================================================================
check('107 cleanAll faulty: 5 buoc, tien trinh 20/40/60/80/100, 11 dinh/13 mat -> 8 dinh/12 mat, watertight', () => {
  const seen = [];
  const r = cleanAllMesh(faulty, { onProgress: (p) => seen.push(p.percent) });
  assert.equal(r.steps.length, 5);
  assert.deepEqual(r.steps.map((s) => s.id), CLEAN_ALL_STEPS.map((s) => s.id));
  assert.deepEqual(r.progressPercents, [20, 40, 60, 80, 100]);
  assert.deepEqual(seen, [20, 40, 60, 80, 100]);
  assert.deepEqual(r.before, { vertices: 11, faces: 13 });
  assert.deepEqual(r.after, { vertices: 8, faces: 12 });
  assert.equal(r.watertight, true);
  assert.equal(r.closed, true);
  assert.deepEqual(r.steps.map((s) => s.removed), [2, 2, 1, 1, 1], 'gop 2 dinh, xoa 2 mat, xoa 1 dinh, lat 1 normal, lap 1 lo');
  assert.deepEqual(r.steps[0].before, { vertices: 11, faces: 13 });
  assert.deepEqual(r.steps[0].after, { vertices: 9, faces: 13 });
  assert.deepEqual(r.steps[1].after, { vertices: 9, faces: 11 });
  assert.deepEqual(r.steps[2].after, { vertices: 8, faces: 11 });
  assert.deepEqual(r.steps[4].after, { vertices: 8, faces: 12 });
  const clean = cleanAllMesh(box);
  assert.deepEqual(clean.after, { vertices: 8, faces: 12 });
  assert.deepEqual(clean.steps.map((s) => s.removed), [0, 0, 0, 0, 0], 'hop sach khong xoa gi');
});
check('107 bao cao mesh: text co ten/so do/the tich; json dung so + deep copy', () => {
  const text = exportMeshReport(box, { format: 'text' });
  assert.ok(text.includes('BAO CAO MESH'), 'co tieu de');
  assert.ok(text.includes('[MESH] box'), 'co ten mesh');
  assert.ok(text.includes('dinh 8, mat 12'), 'co so dinh/mat');
  assert.ok(text.includes('1000000 cm3'), 'co the tich');
  assert.ok(text.includes('60000 cm2'), 'co dien tich');
  assert.ok(text.includes('Watertight: co'), 'co trang thai kin');
  const js = exportMeshReport([box, matBox], { format: 'json' });
  assert.equal(js.kind, 'mesh-report');
  assert.equal(js.meshCount, 2);
  assert.equal(js.totalVertices, 16);
  assert.equal(js.totalFaces, 24);
  assert.equal(js.meshes[0].volumeCm3, 1000000);
  assert.equal(js.meshes[1].textures.textureCount, 3);
  js.meshes[0].volumeCm3 = 0;
  const js2 = exportMeshReport(box, { format: 'json' });
  assert.equal(js2.meshes[0].volumeCm3, 1000000, 'json la deep copy');
  assert.throws(() => exportMeshReport(box, { format: 'xml' }), /hoac 'json'/);
});
check('107 runAllMeshTools: du 8 nhom, 35 cong cu, 35 pass, bao cao + cleanAll dung', () => {
  const r = runAllMeshTools(matBox);
  assert.equal(r.groups.length, 8);
  assert.deepEqual(r.groups.map((g) => g.id), ['view', 'clean', 'splitMerge', 'optimize', 'measure', 'uv', 'material', 'cleanAll']);
  assert.equal(r.totalTools, 35);
  assert.equal(r.totalPassed, 35);
  assert.deepEqual(r.summaryTable.map((s) => [s.group, s.tools, s.passed, s.failed]), [
    ['view', 4, 4, 0], ['clean', 5, 5, 0], ['splitMerge', 4, 4, 0], ['optimize', 5, 5, 0],
    ['measure', 6, 6, 0], ['uv', 6, 6, 0], ['material', 3, 3, 0], ['cleanAll', 2, 2, 0],
  ]);
  assert.deepEqual(r.cleanAll.after, { vertices: 8, faces: 12 });
  assert.equal(r.cleanAll.watertight, true);
  assert.ok(r.report.includes('BAO CAO MESH'), 'co bao cao text');
  assert.ok(r.groups.every((g) => g.tools.every((t) => t.ok)), 'khong tool nao loi');
});
check('107 cau truc cua so: 8 nhom, dung id + ten + ham, tong 35 cong cu', () => {
  assert.equal(MESH_TOOLS_WINDOW.id, 'mesh-tools');
  assert.equal(MESH_TOOLS_WINDOW.groups.length, 8);
  assert.deepEqual(MESH_TOOLS_WINDOW.groups.map((g) => g.id),
    ['view', 'clean', 'splitMerge', 'optimize', 'measure', 'uv', 'material', 'cleanAll']);
  assert.deepEqual(MESH_TOOLS_WINDOW.groups.map((g) => g.tools.length), [4, 5, 5, 4, 6, 6, 4, 3]);
  const total = MESH_TOOLS_WINDOW.groups.reduce((a, g) => a + g.tools.length, 0);
  assert.equal(total, 37, 'cua so mo ta 37 cong cu (runAll chay 35 — splitMeshByRegion + assignMaterial chi co trong cua so)');
  assert.ok(MESH_TOOLS_WINDOW.groups.every((g) => g.tools.every((t) => typeof t.fn === 'string' && t.measures.length > 0)));
});

// ===========================================================================
console.log('');
console.log(`TEST 107-mesh-tools: ${pass} passed, ${fail} failed (total ${pass + fail})`);
if (fail > 0) {
  console.log('FAILURES:');
  for (const name of failures) console.log(`  - ${name}`);
  process.exit(1);
}
