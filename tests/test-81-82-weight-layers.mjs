// tests/test-81-82-weight-layers.mjs — RIGA 2.4 BLEND WEIGHT MỞ RỘNG (81 + 82 + nối 48)
// Node-only, không browser, không three thật. Chạy: node tests/test-81-82-weight-layers.mjs
// Exit 1 khi có FAIL. Đo thật: gradient giảm/tăng, tổng weight = 1, sai số
// mirror/transfer, số influence sau prune, độ giãn mesh, flatten error,
// undo/redo đúng + số đỉnh đổi sau mỗi nét — không chỉ "tồn tại".
import assert from 'node:assert/strict';

import { createWeightData } from '../js/riga2/28-weight-paint.js';
import {
  measureWeightGradient, smoothWeights, blurWeights, sharpenWeights,
  gradientAlongBone, normalizeWeightsMeasured, clampWeights, pruneWeights,
  mirrorWeightsMeasured, transferWeightsMeasured, weightTable, weightHeatmap,
  weightWarnings, measureMeshStretch,
} from '../js/riga2/81-weight-edit.js';
import {
  createWeightLayers, addLayer, setLayerWeight, clearLayer, removeLayer,
  duplicateLayer, setLayerEnabled, setLayerLocked, setLayerOpacity,
  setLayerBlend, mergeLayers, evaluateLayers, flattenLayers, layerSummary,
  layerWeightAt,
} from '../js/riga2/82-weight-layers.js';
import {
  paintWeightsAtPoint, paintStroke, readSkinWeights, getVertexWeights,
  createWeightUndoStack, countChangedVertices, paintWeightsAtPointWithUndo,
  paintStrokeWithUndo, meshToWeightData, applyWeightsDataToMesh,
  BRUSH_BLEND_MODES_48,
} from '../js/riga2/48-weight-brush.js';
import { blendWeightsBetweenBones } from '../js/riga2/80-weight-blend.js';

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

// Fixture chung (như test-80): lưới 6x2, xương upperArm_L/R + spine +
// lowerArm_L/R; trái upperArm_L 0.8 + spine 0.2, phải upperArm_R 0.8 + spine 0.2.
const XS = [-1, -0.6, -0.2, 0.2, 0.6, 1];
function makeLimbData() {
  const positions = [];
  for (const y of [0, 0.3]) for (const x of XS) positions.push([x, y, 0]);
  const indices = [];
  for (let i = 0; i < 5; i++) indices.push(i, i + 1, i + 6, i + 1, i + 7, i + 6);
  const bonePositions = {
    upperArm_L: [-0.7, 0.15, 0], upperArm_R: [0.7, 0.15, 0],
    spine: [0, 0.15, 0], lowerArm_L: [-1, 0.15, 0], lowerArm_R: [1, 0.15, 0],
  };
  const boneSegments = {
    upperArm_L: { head: [-0.4, 0.15, 0], tail: [-1, 0.15, 0] },
    upperArm_R: { head: [0.4, 0.15, 0], tail: [1, 0.15, 0] },
    spine: { head: [0, -0.1, 0], tail: [0, 0.4, 0] },
    lowerArm_L: { head: [-1, 0.15, 0], tail: [-1.3, 0.15, 0] },
    lowerArm_R: { head: [1, 0.15, 0], tail: [1.3, 0.15, 0] },
  };
  const weights = {};
  positions.forEach((p, vi) => {
    weights[String(vi)] = p[0] < 0
      ? { upperArm_L: 0.8, spine: 0.2 }
      : { upperArm_R: 0.8, spine: 0.2 };
  });
  return createWeightData(positions, bonePositions, { indices, boneSegments, weights });
}
const wOf = (data, vi, bone) => data.weights?.[String(vi)]?.[bone] ?? 0;
const sumOf = (data, vi) => Object.values(data.weights?.[String(vi)] || {}).reduce((s, v) => s + v, 0);
const IDENTITY16 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function makeFakeMesh() {
  const positions = [];
  for (const y of [0, 0.3]) for (const x of XS) positions.push([x, y, 0]);
  const n = positions.length;
  const posArr = new Float32Array(n * 3);
  const nrmArr = new Float32Array(n * 3);
  const siArr = new Uint16Array(n * 4);
  const swArr = new Float32Array(n * 4);
  positions.forEach((p, i) => {
    posArr[i * 3] = p[0]; posArr[i * 3 + 1] = p[1]; posArr[i * 3 + 2] = p[2];
    nrmArr[i * 3 + 2] = 1;
    if (p[0] < 0) { siArr[i * 4] = 0; siArr[i * 4 + 1] = 2; }
    else { siArr[i * 4] = 1; siArr[i * 4 + 1] = 2; }
    swArr[i * 4] = 0.8; swArr[i * 4 + 1] = 0.2;
  });
  const idx = [];
  for (let i = 0; i < 5; i++) idx.push(i, i + 1, i + 6, i + 1, i + 7, i + 6);
  const bones = ['upperArm_L', 'upperArm_R', 'spine'].map((name) => ({
    name, matrixWorld: { elements: [...IDENTITY16] }, children: [],
  }));
  return {
    geometry: {
      attributes: {
        position: { array: posArr, itemSize: 3, count: n },
        normal: { array: nrmArr, itemSize: 3, count: n },
        skinIndex: { array: siArr, itemSize: 4, count: n },
        skinWeight: { array: swArr, itemSize: 4, count: n },
      },
      index: { array: new Uint16Array(idx) },
    },
    skeleton: { bones },
    matrixWorld: { elements: [...IDENTITY16] },
  };
}

// ===========================================================================
// MODULE 81 — SMOOTH / BLUR / SHARPEN
// ===========================================================================
check('81 smooth: gai weight 0.1 giữa vùng 0.8 được làm mượt, gradient giảm', () => {
  const d = makeLimbData();
  d.weights['2'] = { upperArm_L: 0.1, spine: 0.9 }; // gai tại v2
  const before = measureWeightGradient(d, 'upperArm_L');
  assert.ok(before.meanGradient > 0.1, `gradient truoc ${before.meanGradient}`);
  const { data, report } = smoothWeights(d, 'upperArm_L', { passes: 2, strength: 1 });
  assert.ok(report.gradientAfter < report.gradientBefore, `sau ${report.gradientAfter} < truoc ${report.gradientBefore}`);
  assert.ok(report.gradientReduction > 0, 'gradientReduction > 0');
  assert.ok(report.gradientReductionPct > 20, `giam ${report.gradientReductionPct}%`);
  approx(wOf(data, 2, 'upperArm_L'), 0.5 / 1.4, 0.05, 'v2 keo ve trung binh ke (sau normalize)');
  approx(sumOf(data, 2), 1, 1e-6, 'v2 tong=1 sau smooth');
  assert.ok(report.changedVertices >= 1, 'co dinh doi');
  console.log(`  (smooth: gradient ${report.gradientBefore} -> ${report.gradientAfter}, giam ${report.gradientReductionPct}%)`);
});
check('81 blur (rings=2): gradient giảm; sharpen: gai spine 0.5 -> gradient tăng', () => {
  const d = makeLimbData();
  d.weights['2'] = { upperArm_L: 0.1, spine: 0.9 };
  const b = blurWeights(d, 'upperArm_L', {});
  assert.ok(b.report.gradientAfter < b.report.gradientBefore, 'blur giam gradient');
  assert.ok(b.report.rings >= 2, 'blur dung rings>=2');
  const d2 = makeLimbData();
  d2.weights['2'] = { upperArm_L: 0.5, spine: 0.5 }; // spine gai 0.5 giua vung 0.2
  const s = sharpenWeights(d2, 'spine', { strength: 1 });
  assert.ok(s.report.gradientAfter > s.report.gradientBefore, `sharpen tang gradient ${s.report.gradientBefore} -> ${s.report.gradientAfter}`);
  assert.ok(s.report.gradientIncrease > 0, 'gradientIncrease > 0');
  approx(sumOf(s.data, 2), 1, 1e-6, 'tong=1 sau sharpen');
  assert.throws(() => smoothWeights(d, 'upperArm_L', { locked: ['upperArm_L'] }), /bị khóa/);
  console.log(`  (sharpen spine: gradient ${s.report.gradientBefore} -> ${s.report.gradientAfter})`);
});
check('81 gradient dọc xương: slope 1.667/m, head 0 -> tail 1, thứ tự đúng', () => {
  const d = makeLimbData();
  const { data, report } = gradientAlongBone(d, 'upperArm_L', { from: 0, to: 1, curve: 'linear' });
  approx(report.slopePerMeter, 1 / 0.6, 1e-4, 'slope');
  approx(report.segmentLength, 0.6, 1e-9, 'doan xuong 0.6 m');
  approx(report.minWeight, 0, 1e-9, 'min 0');
  approx(report.maxWeight, 1, 1e-9, 'max 1');
  // Sau normalize: v0 (tail) 1/1.2=0.833, v1 0.625, v2 (ngoai head) 0.
  approx(wOf(data, 0, 'upperArm_L'), 1 / 1.2, 1e-4, 'v0 tail cao nhat');
  approx(wOf(data, 1, 'upperArm_L'), (1 / 3) / (1 / 3 + 0.2), 1e-4, 'v1 giua');
  approx(wOf(data, 2, 'upperArm_L'), 0, 1e-9, 'v2 ngoai head = 0');
  assert.ok(report.changedVertices >= 3, 'doi it nhat 3 dinh');
  assert.throws(() => gradientAlongBone(d, 'khongCo', {}), /thiếu boneSegments/);
});

// ===========================================================================
// MODULE 81 — NORMALIZE / CLAMP / PRUNE
// ===========================================================================
check('81 normalize đo được: tổng 1.4 -> sai số 0.4 về 0', () => {
  const d = makeLimbData();
  d.weights['0'] = { upperArm_L: 1.0, spine: 0.4 };
  const { data, report } = normalizeWeightsMeasured(d, {});
  approx(report.maxSumErrorBefore, 0.4, 1e-9, 'truoc 0.4');
  assert.ok(report.maxSumErrorAfter <= 1e-6, `sau ${report.maxSumErrorAfter}`);
  approx(wOf(data, 0, 'upperArm_L'), 1 / 1.4, 1e-6, 'v0 wA chuan hoa');
  approx(wOf(data, 0, 'spine'), 0.4 / 1.4, 1e-6, 'v0 wB chuan hoa');
  assert.equal(report.changedVertices >= 1, true);
});
check('81 clamp: 1.5 -> 0.9, 0.005 -> 0.05 (min), tổng vẫn = 1', () => {
  const d = makeLimbData();
  d.weights['0'] = { upperArm_L: 1.5, spine: 0.2 };
  d.weights['1'] = { upperArm_L: 0.8, spine: 0.005 };
  const { data, report } = clampWeights(d, { min: 0.05, max: 0.9 });
  assert.equal(report.clampedCount, 2, '2 gia tri bi kep');
  assert.ok(report.maxSumErrorAfter <= 1e-6, `tong=1 sau clamp ${report.maxSumErrorAfter}`);
  assert.ok(wOf(data, 0, 'upperArm_L') <= 0.9 + 1e-9, 'v0 wA <= 0.9');
  assert.throws(() => clampWeights(d, { min: 0.8, max: 0.2 }), /0 <= min <= max <= 1/);
});
check('81 prune: influence 0.001 bị xóa, còn 24 influence, tổng = 1', () => {
  const d = makeLimbData();
  d.weights['0'] = { upperArm_L: 0.8, spine: 0.199, lowerArm_L: 0.001 };
  const { data, report } = pruneWeights(d, { threshold: 0.01 });
  assert.equal(report.removedInfluences, 1, 'xoa 1 influence');
  assert.equal(report.remainingInfluences, 24, 'con 24 influence (25-1: base 24 + 1 them)');
  approx(report.remainingMean, 24 / 12, 1e-4, 'trung binh/vertex');
  assert.equal(report.verticesEmptied, 0, 'khong dinh nao rong');
  assert.equal(wOf(data, 0, 'lowerArm_L'), 0, 'v0 het lowerArm_L');
  assert.ok(report.maxSumErrorAfter <= 1e-6, `tong=1 ${report.maxSumErrorAfter}`);
  assert.throws(() => pruneWeights(d, { threshold: 1.5 }), /threshold/);
});

// ===========================================================================
// MODULE 81 — MIRROR / TRANSFER
// ===========================================================================
check('81 mirror: leftToRight sửa bên phải lệch, sai số đối xứng = 0', () => {
  const d = makeLimbData();
  d.weights['5'] = { upperArm_R: 0.5, spine: 0.2 }; // v5 (x=1) lệch
  const { data, report } = mirrorWeightsMeasured(d, { axis: 'x', direction: 'leftToRight' });
  approx(wOf(data, 5, 'upperArm_R'), 0.8, 1e-6, 'v5 duoc mirror tu v0');
  approx(report.maxError, 0, 1e-6, 'sai so doi xung 0');
  assert.equal(report.mismatches, 0, '0 mismatch');
  assert.ok(report.checkedPairs > 0, 'co cap kiem tra');
  // Dữ liệu đã đối xứng: mirror 'all' không đổi gì, sai số 0.
  const d2 = makeLimbData();
  const r2 = mirrorWeightsMeasured(d2, { axis: 'x', direction: 'all' });
  approx(r2.report.maxError, 0, 1e-6, 'doi xung san -> 0');
  console.log(`  (mirror: checked=${report.checkedPairs}, maxError=${report.maxError})`);
});
check('81 transfer: mesh đích dịch 0.01 m — meanDistance 0.01, weight khớp nguồn', () => {
  const src = makeLimbData();
  const tgt = makeLimbData();
  tgt.positions = tgt.positions.map((p) => [p[0] + 0.01, p[1], p[2]]);
  tgt.weights = {};
  const { data, report } = transferWeightsMeasured(src, tgt, {});
  assert.equal(report.transferredVertices, 12, 'chuyen 12 dinh');
  assert.equal(report.skippedVertices, 0, 'khong skip');
  approx(report.meanDistance, 0.01, 1e-9, 'meanDistance 0.01');
  approx(report.maxDistance, 0.01, 1e-9, 'maxDistance 0.01');
  approx(wOf(data, 0, 'upperArm_L'), 0.8, 1e-6, 'v0 nhan weight nguon');
  // maxDistance quá nhỏ -> skip hết.
  const r2 = transferWeightsMeasured(src, tgt, { maxDistance: 0.001 });
  assert.equal(r2.report.transferredVertices, 0, 'skip het');
  assert.equal(r2.report.skippedVertices, 12, '12 skip');
});

// ===========================================================================
// MODULE 81 — BẢNG ĐO / HEATMAP / CẢNH BÁO / GIÃN MESH
// ===========================================================================
check('81 weightTable: top influence đúng, tổng=1, 0 đỉnh lỗi', () => {
  const d = makeLimbData();
  const { rows, summary } = weightTable(d, {});
  assert.equal(rows.length, 12);
  assert.equal(rows[0].topBone, 'upperArm_L');
  approx(rows[0].topWeight, 0.8, 1e-9, 'v0 top 0.8');
  approx(rows[0].sum, 1, 1e-9, 'v0 tong 1');
  assert.equal(rows[0].influenceCount, 2);
  assert.equal(rows[5].topBone, 'upperArm_R');
  assert.equal(summary.zeroInfluence, 0);
  assert.equal(summary.overInfluenced, 0);
  approx(summary.maxSumError, 0, 1e-9, 'maxSumError 0');
});
check('81 heatmap: weight 0 -> xanh dương, 0.8 -> cam-đỏ, min/max/mean đúng', () => {
  const d = makeLimbData();
  const hm = weightHeatmap(d, 'upperArm_L');
  assert.deepEqual(hm.entries[5].color, [0, 0, 1], 'v5 weight 0 -> xanh');
  approx(hm.entries[0].weight, 0.8, 1e-9, 'v0 weight 0.8');
  approx(hm.entries[0].color[0], 1, 1e-9, 'v0 do = 1');
  approx(hm.entries[0].color[1], 0.8, 1e-4, 'v0 luc 0.8 (vung vang-do)');
  approx(hm.min, 0, 1e-9, 'min 0');
  approx(hm.max, 0.8, 1e-9, 'max 0.8');
  approx(hm.mean, 0.4, 1e-9, 'mean 0.4 (6 dinh 0.8, 6 dinh 0)');
  assert.throws(() => weightHeatmap(d, null), /bone bắt buộc/);
});
check('81 warnings: sạch 0 cảnh báo; hỏng 1 đỉnh 0-influence + 1 đỉnh tổng 1.5', () => {
  const clean = weightWarnings(makeLimbData(), {});
  assert.equal(clean.warnings.length, 0, 'sach');
  const d = makeLimbData();
  delete d.weights['3'];
  d.weights['4'] = { upperArm_R: 1.2, spine: 0.3 };
  const w = weightWarnings(d, {});
  assert.equal(w.counts.zero, 1, '1 dinh 0 influence');
  assert.equal(w.counts.unnormalized, 1, '1 dinh tong 1.5');
  assert.equal(w.counts.over, 0, '0 dinh qua influence');
  assert.ok(w.warnings.some((x) => x.vertexIndex === 3 && x.kind === 'zero-influence'));
  assert.ok(w.warnings.some((x) => x.vertexIndex === 4 && x.kind === 'unnormalized'));
});
check('81 giãn mesh: identity giãn 0; xoay upperArm_L 30° giãn max > 1%', () => {
  const d = makeLimbData();
  const id = measureMeshStretch(d, {});
  assert.equal(id.edgeCount, 21, '21 canh');
  approx(id.maxStretch, 0, 1e-12, 'identity khong gian');
  const c = Math.cos(Math.PI / 6); const s = Math.sin(Math.PI / 6);
  const rotZ30 = [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const r = measureMeshStretch(d, { upperArm_L: rotZ30 });
  assert.ok(r.maxStretch > 0.01, `maxStretch ${r.maxStretch} > 1%`);
  assert.ok(r.meanStretch > 0, `meanStretch ${r.meanStretch}`);
  assert.equal(r.stretchedEdges.length, 10, 'tra 10 canh gian nhat');
  assert.ok(r.stretchedEdges[0].stretch >= r.stretchedEdges[9].stretch, 'sap giam dan');
  console.log(`  (giãn mesh xoay 30°: max=${r.maxStretch} (${r.maxStretchPct}%), mean=${r.meanStretch})`);
});

// ===========================================================================
// MODULE 82 — LAYERS
// ===========================================================================
check('82 layers: base + correction opacity 0.5 -> 0.9 (không normalize), sum=1 khi normalize', () => {
  const base = makeLimbData();
  let stack = createWeightLayers(base);
  const { stack: s1, layer } = addLayer(stack, 'correction');
  assert.equal(layer.id, 1);
  const { stack: s1b } = setLayerOpacity(s1, 1, 0.5);
  const { stack: s2 } = setLayerWeight(s1b, 1, 0, 'upperArm_L', 1.0);
  const raw = evaluateLayers(s2, { autoNormalize: false });
  approx(wOf(raw, 0, 'upperArm_L'), 0.9, 1e-9, '0.8*0.5+1.0*0.5=0.9');
  approx(wOf(raw, 0, 'spine'), 0.2, 1e-9, 'spine khong doi');
  const norm = evaluateLayers(s2, {});
  approx(sumOf(norm, 0), 1, 1e-6, 'tong=1 sau normalize');
  approx(layerWeightAt(s2, 1, 0, 'upperArm_L'), 1.0, 1e-9, 'doc lai layer');
  const sum = layerSummary(s2);
  assert.equal(sum.layerCount, 1);
  assert.equal(sum.layers[0].vertices, 1);
  assert.equal(sum.layers[0].influences, 1);
});
check('82 layers: tắt lớp -> về base; khóa lớp -> sửa/xóa đều throw', () => {
  const base = makeLimbData();
  let stack = createWeightLayers(base);
  ({ stack } = addLayer(stack, 'correction'));
  ({ stack } = setLayerWeight(stack, 1, 0, 'upperArm_L', 1.0));
  const off = setLayerEnabled(stack, 1, false).stack;
  approx(wOf(evaluateLayers(off, {}), 0, 'upperArm_L'), 0.8, 1e-9, 'tat lop -> base 0.8');
  const locked = setLayerLocked(stack, 1, true).stack;
  assert.throws(() => setLayerWeight(locked, 1, 0, 'upperArm_L', 0.5), /KHÓA/);
  assert.throws(() => clearLayer(locked, 1), /KHÓA/);
  assert.throws(() => removeLayer(locked, 1), /KHÓA/);
  // Mở khóa lại sửa được; opacity 0 cũng tương đương tắt.
  const unlocked = setLayerLocked(locked, 1, false).stack;
  const r = setLayerWeight(unlocked, 1, 0, 'upperArm_L', 0.5);
  assert.equal(r.changed, true);
  const op0 = setLayerOpacity(stack, 1, 0).stack;
  approx(wOf(evaluateLayers(op0, {}), 0, 'upperArm_L'), 0.8, 1e-9, 'opacity 0 -> base');
  assert.throws(() => setLayerOpacity(stack, 1, 1.5), /opacity/);
  assert.throws(() => setLayerWeight(stack, 99, 0, 'upperArm_L', 0.5), /không có layer/);
});
check('82 flatten: không cắt -> sai số 0; prune 0.05 -> cắt 1 influence, sai số > 0, tổng=1', () => {
  const base = makeLimbData();
  let stack = createWeightLayers(base);
  ({ stack } = addLayer(stack, 'detail'));
  ({ stack } = setLayerWeight(stack, 1, 0, 'lowerArm_L', 0.02));
  const noCut = flattenLayers(stack, {});
  approx(noCut.report.maxError, 0, 1e-6, 'khong cat -> sai so 0');
  assert.equal(noCut.report.droppedInfluences, 0);
  assert.equal(noCut.report.prunedInfluences, 0);
  assert.equal(noCut.report.flattenedLayers, 1);
  const pruned = flattenLayers(stack, { pruneThreshold: 0.05 });
  assert.equal(pruned.report.prunedInfluences, 1, 'cat 1 influence nho');
  assert.ok(pruned.report.maxError > 0.01, `sai so ${pruned.report.maxError}`);
  assert.ok(pruned.report.maxError < 0.05, `sai so nho ${pruned.report.maxError}`);
  assert.equal(wOf(pruned.data, 0, 'lowerArm_L'), 0, 'da cat');
  assert.ok(pruned.report.maxSumError <= 1e-6, `tong=1 ${pruned.report.maxSumError}`);
  console.log(`  (flatten prune: maxError=${pruned.report.maxError}, meanError=${pruned.report.meanError})`);
});
check('82 merge/duplicate/remove: gộp 2 lớp, nhân bản giữ nguyên, xóa lớp thường được', () => {
  const base = makeLimbData();
  let stack = createWeightLayers(base);
  ({ stack } = addLayer(stack, 'A'));
  ({ stack } = addLayer(stack, 'B'));
  ({ stack } = setLayerWeight(stack, 1, 0, 'upperArm_L', 1.0));
  ({ stack } = setLayerWeight(stack, 2, 1, 'upperArm_L', 0.3));
  const merged = mergeLayers(stack, 1, 2);
  assert.equal(merged.mergedInto, 'B');
  assert.equal(merged.removedLayer, 'A');
  assert.equal(layerSummary(merged.stack).layerCount, 1);
  approx(layerWeightAt(merged.stack, 2, 0, 'upperArm_L'), 1.0, 1e-9, 'A gop vao B');
  approx(layerWeightAt(merged.stack, 2, 1, 'upperArm_L'), 0.3, 1e-9, 'B giu nguyen');
  const dup = duplicateLayer(merged.stack, 2, 'B_copy');
  assert.equal(layerSummary(dup.stack).layerCount, 2);
  assert.equal(dup.layer.locked, false, 'ban sao mo khoa');
  assert.equal(dup.layer.name, 'B_copy');
  const removed = removeLayer(dup.stack, dup.layer.id);
  assert.equal(layerSummary(removed.stack).layerCount, 1);
  assert.throws(() => mergeLayers(stack, 1, 1), /khác targetId/);
  assert.throws(() => addLayer(stack, 'x', { blend: 'nope' }), /blend lạ/);
});

// ===========================================================================
// NỐI BRUSH 48 — BLEND MODE + UNDO/REDO + CHUYỂN ĐỔI MESH <-> DATA
// ===========================================================================
check('48 bridge: meshToWeightData round-trip, applyWeightsDataToMesh ghi lại đúng', () => {
  const mesh = makeFakeMesh();
  const data = meshToWeightData(mesh, {});
  assert.equal(data.positions.length, 12);
  approx(wOf(data, 0, 'upperArm_L'), 0.8, 1e-9, 'v0 0.8');
  approx(wOf(data, 5, 'upperArm_R'), 0.8, 1e-9, 'v5 0.8');
  data.weights['0'] = { upperArm_L: 0.5, spine: 0.5 };
  const r = applyWeightsDataToMesh(mesh, data, {});
  assert.equal(r.writtenVertices, 12);
  assert.equal(r.droppedInfluences, 0);
  assert.ok(r.maxSumError <= 1e-6, `maxSumError ${r.maxSumError}`);
  assert.deepEqual(getVertexWeights(mesh, 0), { upperArm_L: 0.5, spine: 0.5 });
  assert.deepEqual(BRUSH_BLEND_MODES_48, ['distance', 'directional', 'zone', 'linear', 'smoothstep', 'curve']);
  assert.throws(() => applyWeightsDataToMesh(mesh, { positions: [[0, 0, 0]] }, {}), /vertex/);
});
check('48 bridge: blend module 80 trên mesh thật qua meshToWeightData -> apply', () => {
  const mesh = makeFakeMesh();
  const bonePositions = {
    upperArm_L: [-0.7, 0.15, 0], upperArm_R: [0.7, 0.15, 0], spine: [0, 0.15, 0],
  };
  const boneSegments = {
    upperArm_L: { head: [-0.4, 0.15, 0], tail: [-1, 0.15, 0] },
    upperArm_R: { head: [0.4, 0.15, 0], tail: [1, 0.15, 0] },
    spine: { head: [0, -0.1, 0], tail: [0, 0.4, 0] },
  };
  const data = meshToWeightData(mesh, { bonePositions, boneSegments });
  const { data: blended, report } = blendWeightsBetweenBones(data, {
    boneA: 'upperArm_L', boneB: 'spine', mode: 'distance', curve: 'linear',
  });
  const applied = applyWeightsDataToMesh(mesh, blended, {});
  assert.ok(applied.maxSumError <= 1e-6, `tong=1 ${applied.maxSumError}`);
  // v2 (-0.2,0,0): f=0.5556 -> upperArm_L 0.4444 sau khi ghi lại mesh.
  approx(getVertexWeights(mesh, 2).upperArm_L, 1 * (1 - 0.25 / 0.45), 1e-4, 'v2 tren mesh sau blend');
  assert.ok(report.changedVertices > 0, 'co dinh doi');
});
check('48 undo: dab đổi 4 đỉnh, undo trả đúng gốc, redo đổi lại', () => {
  const mesh = makeFakeMesh();
  const before = readSkinWeights(mesh);
  const stack = createWeightUndoStack(mesh, { limit: 10 });
  assert.equal(stack.canUndo, false);
  const res = paintWeightsAtPointWithUndo(mesh, [-0.7, 0.15, 0], 'upperArm_L',
    { radius: 0.5, strength: 1, mode: 'draw', target: 1 }, stack);
  assert.equal(res.changedVertices, 4, 'dab doi 4 dinh trong ban kinh 0.5');
  assert.equal(stack.depth, 2, '2 snapshot (truoc + sau)');
  assert.equal(stack.canUndo, true);
  assert.equal(countChangedVertices(before, readSkinWeights(mesh)), 4, 'do lai = 4');
  const u = stack.undo();
  assert.equal(u.undone, true);
  assert.equal(u.changedVertices, 4, 'undo doi 4 dinh ve');
  assert.deepEqual(getVertexWeights(mesh, 0), { upperArm_L: 0.8, spine: 0.2 }, 'undo tra dung goc');
  assert.equal(countChangedVertices(before, readSkinWeights(mesh)), 0, 'sau undo = goc');
  const r = stack.redo();
  assert.equal(r.redone, true);
  assert.equal(r.changedVertices, 4, 'redo doi 4 dinh');
  assert.ok(getVertexWeights(mesh, 0).upperArm_L > 0.8, 'redo tang weight tro lai');
  assert.equal(stack.undo().undone, true);
  assert.equal(stack.undo().undone, false, 'het lich su undo -> false');
});
check('48 undo: stroke 1 dab qua raycaster giả, đổi 4 đỉnh, undo đúng', () => {
  const mesh = makeFakeMesh();
  const raycaster = {
    setFromCamera() {},
    intersectObject: () => [{ point: { x: -0.7, y: 0.15, z: 0 } }],
  };
  const stack = createWeightUndoStack(mesh, {});
  const res = paintStrokeWithUndo(mesh, raycaster,
    [{ x: 0, y: 0 }, { x: 0.5, y: 0 }], {}, 'upperArm_L',
    { radius: 0.5, strength: 1, mode: 'draw', target: 1, spacing: 0.1 }, stack);
  assert.equal(res.dabs, 1, 'diem thu 2 trung hit cu -> skip spacing');
  assert.equal(res.changedVertices, 4, 'stroke doi 4 dinh');
  assert.equal(stack.depth, 2, '1 cap snapshot cho ca stroke');
  const u = stack.undo();
  assert.equal(u.undone, true);
  assert.equal(countChangedVertices(readSkinWeights(mesh), readSkinWeights(mesh)), 0, 'snapshot goc on dinh');
  assert.deepEqual(getVertexWeights(mesh, 0), { upperArm_L: 0.8, spine: 0.2 }, 'undo stroke tra goc');
});
check('48 regression: paintWeightsAtPoint thường vẫn đổi đúng, không vỡ hành vi cũ', () => {
  const mesh = makeFakeMesh();
  const res = paintWeightsAtPoint(mesh, [-0.7, 0.15, 0], 'upperArm_L',
    { radius: 0.5, strength: 1, mode: 'draw', target: 1 });
  assert.equal(res.affected, 4, '4 dinh trong ban kinh');
  assert.equal(res.painted.length, 4, '4 dinh duoc ve');
  assert.ok(res.painted.every((p) => p.after > p.before), 'weight tang');
});

// ===========================================================================
console.log('');
console.log(`TEST 81-82-weight-layers: ${pass} passed, ${fail} failed (total ${pass + fail})`);
if (fail > 0) {
  console.log('FAILURES:');
  for (const name of failures) console.log(`  - ${name}`);
  process.exit(1);
}
