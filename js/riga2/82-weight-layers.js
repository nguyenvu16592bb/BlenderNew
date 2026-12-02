// 82-weight-layers.js — RIGA 2.4 BLEND WEIGHT MỞ RỘNG (vượt 2.060 mục)
// Weight layer: nhiều lớp weight chồng nhau trên cùng 1 mesh.
//   stack = {
//     base: weightData (kiểu module 28 — lớp nền, luôn bật),
//     layers: [{ id, name, weights: {vertexIndex: {bone: w}}, enabled,
//                locked, opacity 0..1, blend: 'override'|'add' }],
//     nextId: number,
//   }
// Ngữ nghĩa gộp (evaluate/flatten), theo thứ tự layers:
//   - blend 'override' (mặc định): weight lớp trộn vào kết quả theo opacity:
//       w = w_base * (1 - op) + w_layer * op — từng xương, từng đỉnh.
//       Lớp không ghi weight cho (đỉnh, xương) nào thì không chạm chỗ đó.
//   - blend 'add': w = clamp(w_base + w_layer * op, 0, 1).
//   Sau khi gộp xong: normalize mỗi đỉnh về tổng = 1 (giữ tối đa
//   maxInfluences influence lớn nhất), trừ khi opts.autoNormalize=false.
// Lớp khóa (locked): setLayerWeight / removeLayer / clearLayer trên lớp khóa
//   đều throw — lớp khóa không bị sửa. Bật/tắt (enabled) và đổi opacity thì
//   lớp khóa vẫn cho (đó là điều khiển hiển thị, không sửa nội dung).
// flattenLayers: gộp toàn bộ lớp đang bật thành 1 bộ weight duy nhất.
//   Sai số flatten (report.maxError/meanError) = chênh lệch lớn nhất/trung
//   bình giữa kết quả flatten và evaluateLayers trực tiếp — chênh lệch này
//   chỉ xuất hiện khi flatten cắt influence (maxInfluences) hoặc prune
//   (pruneThreshold); không cắt gì thì sai số = 0 (đo được, không khẳng định
//   miệng).
// ES module thuần: không DOM, không import three, không side-effect. Các hàm
// mutate stack TRẢ stack mới (clone) — trừ khi tên hàm nói rõ — để undo/redo
// ở tầng trên giữ snapshot đơn giản.
// Giới hạn thật:
// - Layer lưu weight thưa (sparse): chỉ đỉnh/xương được ghi mới có entry;
//   đỉnh chưa ghi ở lớp nào thì lấy base.
// - Không có versioning/merge 3 chiều: mergeLayers gộp 2 lớp thành 1 lớp
//   mới (lớp nguồn bị xóa), thứ tự lớp sau merge giữ vị trí lớp đích.
// - Opacity trộn theo từng xương độc lập, không phải trộn "cả đỉnh" —
//   2 lớp cùng ghi 2 xương khác nhau trên 1 đỉnh sẽ cộng dồn cả 2.

import { cloneWeightData } from './28-weight-paint.js';

const MAX_INFLUENCES_DEFAULT = 4;

function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function vertexWeight(weights, vi, bone) {
  return (weights?.[String(vi)]?.[bone]) ?? 0;
}
function weightSum(weights, vi) {
  return Object.values(weights[String(vi)] || {}).reduce((s, w) => s + w, 0);
}
function normalizeVertexWeights(weights, vi, maxInfluences = MAX_INFLUENCES_DEFAULT) {
  const w = weights[String(vi)];
  if (!w) return;
  const entries = Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, Math.max(1, maxInfluences));
  const sum = entries.reduce((s, [, v]) => s + v, 0);
  if (sum <= 1e-9) return;
  const next = {};
  for (const [b, v] of entries) next[b] = +(v / sum).toFixed(6);
  weights[String(vi)] = next;
}
function cloneStack(stack) {
  return {
    base: cloneWeightData(stack.base),
    layers: stack.layers.map((l) => ({
      id: l.id, name: l.name,
      weights: JSON.parse(JSON.stringify(l.weights || {})),
      enabled: l.enabled, locked: l.locked,
      opacity: l.opacity, blend: l.blend,
    })),
    nextId: stack.nextId,
  };
}
function findLayer(stack, layerId) {
  const layer = stack.layers.find((l) => l.id === layerId);
  if (!layer) throw new Error(`findLayer: không có layer id '${layerId}' (có: ${stack.layers.map((l) => l.id).join(', ') || 'không có layer nào'}).`);
  return layer;
}

// ---------------------------------------------------------------- create ---
// createWeightLayers(baseData, opts): stack mới với base = clone của baseData.
// opts: {layers: [{name, weights, enabled, locked, opacity, blend}]}.
export function createWeightLayers(baseData, opts = {}) {
  if (!baseData || !Array.isArray(baseData.positions)) throw new Error('createWeightLayers: baseData.positions bắt buộc.');
  const stack = {
    base: cloneWeightData(baseData),
    layers: [],
    nextId: 1,
  };
  for (const l of opts.layers || []) {
    const created = addLayer(stack, l.name || `layer_${stack.nextId}`, {
      weights: l.weights, enabled: l.enabled, locked: l.locked,
      opacity: l.opacity, blend: l.blend,
    });
    stack.layers = created.stack.layers;
    stack.nextId = created.stack.nextId;
  }
  return stack;
}

// ------------------------------------------------------------------- add ---
// addLayer(stack, name, opts): thêm lớp trống (hoặc với weights cho trước).
// opts: {weights, enabled=true, locked=false, opacity=1, blend='override'}.
// Trả {stack, layer} — layer là bản sao trong stack mới.
export function addLayer(stack, name, opts = {}) {
  if (!stack || !stack.base) throw new Error('addLayer: stack phải tạo bằng createWeightLayers.');
  if (!name || typeof name !== 'string') throw new Error('addLayer: name bắt buộc.');
  const out = cloneStack(stack);
  const opacity = opts.opacity ?? 1;
  if (!(opacity >= 0 && opacity <= 1)) throw new Error('addLayer: opacity phải trong [0, 1].');
  const blend = opts.blend || 'override';
  if (blend !== 'override' && blend !== 'add') throw new Error(`addLayer: blend lạ '${blend}' (override | add).`);
  const layer = {
    id: out.nextId,
    name,
    weights: JSON.parse(JSON.stringify(opts.weights || {})),
    enabled: opts.enabled !== false,
    locked: opts.locked === true,
    opacity,
    blend,
  };
  out.layers.push(layer);
  out.nextId += 1;
  return { stack: out, layer: { ...layer, weights: JSON.parse(JSON.stringify(layer.weights)) } };
}

// -------------------------------------------------------------- set weight ---
// setLayerWeight(stack, layerId, vertexIndex, bone, value): ghi weight vào 1
// lớp. Lớp khóa -> throw. value <= 0 xóa entry. Trả {stack, changed}.
export function setLayerWeight(stack, layerId, vertexIndex, bone, value) {
  if (!stack || !stack.base) throw new Error('setLayerWeight: stack phải tạo bằng createWeightLayers.');
  if (!bone) throw new Error('setLayerWeight: bone bắt buộc.');
  if (!Number.isInteger(vertexIndex) || vertexIndex < 0 || vertexIndex >= stack.base.positions.length) {
    throw new Error(`setLayerWeight: vertexIndex ${vertexIndex} ngoài mesh (0..${stack.base.positions.length - 1}).`);
  }
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error('setLayerWeight: value phải trong [0, 1].');
  }
  const out = cloneStack(stack);
  const layer = findLayer(out, layerId);
  if (layer.locked) throw new Error(`setLayerWeight: layer '${layer.name}' (id ${layerId}) đang KHÓA — không sửa được.`);
  const key = String(vertexIndex);
  if (!layer.weights[key]) layer.weights[key] = {};
  const before = layer.weights[key][bone] ?? 0;
  if (value <= 0) delete layer.weights[key][bone];
  else layer.weights[key][bone] = +value.toFixed(6);
  if (Object.keys(layer.weights[key]).length === 0) delete layer.weights[key];
  return { stack: out, changed: Math.abs((layer.weights[key]?.[bone] ?? 0) - before) > 1e-9 };
}
// clearLayer(stack, layerId): xóa toàn bộ weight trong lớp. Lớp khóa -> throw.
export function clearLayer(stack, layerId) {
  const out = cloneStack(stack);
  const layer = findLayer(out, layerId);
  if (layer.locked) throw new Error(`clearLayer: layer '${layer.name}' (id ${layerId}) đang KHÓA — không xóa được.`);
  const removed = Object.keys(layer.weights).length;
  layer.weights = {};
  return { stack: out, removedVertices: removed };
}
// removeLayer(stack, layerId): xóa lớp khỏi stack. Lớp khóa -> throw.
export function removeLayer(stack, layerId) {
  const out = cloneStack(stack);
  const layer = findLayer(out, layerId);
  if (layer.locked) throw new Error(`removeLayer: layer '${layer.name}' (id ${layerId}) đang KHÓA — không xóa được.`);
  out.layers = out.layers.filter((l) => l.id !== layerId);
  return { stack: out, removed: layer.name };
}
// duplicateLayer(stack, layerId, newName): nhân bản lớp (kể cả lớp khóa —
// bản sao mới mở khóa mặc định để sửa được). Trả {stack, layer}.
export function duplicateLayer(stack, layerId, newName = null) {
  const out = cloneStack(stack);
  const src = findLayer(out, layerId);
  const layer = {
    id: out.nextId,
    name: newName || `${src.name}_copy`,
    weights: JSON.parse(JSON.stringify(src.weights)),
    enabled: src.enabled, locked: false,
    opacity: src.opacity, blend: src.blend,
  };
  out.layers.push(layer);
  out.nextId += 1;
  return { stack: out, layer: { ...layer, weights: JSON.parse(JSON.stringify(layer.weights)) } };
}

// ------------------------------------------------------- enable/lock/opacity ---
export function setLayerEnabled(stack, layerId, enabled) {
  const out = cloneStack(stack);
  findLayer(out, layerId).enabled = enabled === true;
  return { stack: out };
}
export function setLayerLocked(stack, layerId, locked) {
  const out = cloneStack(stack);
  findLayer(out, layerId).locked = locked === true;
  return { stack: out };
}
export function setLayerOpacity(stack, layerId, opacity) {
  if (!(opacity >= 0 && opacity <= 1)) throw new Error('setLayerOpacity: opacity phải trong [0, 1].');
  const out = cloneStack(stack);
  findLayer(out, layerId).opacity = opacity;
  return { stack: out };
}
export function setLayerBlend(stack, layerId, blend) {
  if (blend !== 'override' && blend !== 'add') throw new Error(`setLayerBlend: blend lạ '${blend}' (override | add).`);
  const out = cloneStack(stack);
  findLayer(out, layerId).blend = blend;
  return { stack: out };
}

// ------------------------------------------------------------- merge layers ---
// mergeLayers(stack, sourceId, targetId): gộp lớp nguồn vào lớp đích
// (override theo opacity của nguồn, rồi cộng dồn), xóa lớp nguồn. Lớp đích
// khóa -> throw (không sửa được đích). Lớp nguồn khóa vẫn gộp được (chỉ đọc).
// Trả {stack, mergedInto, removedLayer}.
export function mergeLayers(stack, sourceId, targetId) {
  if (sourceId === targetId) throw new Error('mergeLayers: sourceId phải khác targetId.');
  const out = cloneStack(stack);
  const src = findLayer(out, sourceId);
  const dst = findLayer(out, targetId);
  if (dst.locked) throw new Error(`mergeLayers: layer đích '${dst.name}' đang KHÓA — không gộp vào được.`);
  for (const [vi, w] of Object.entries(src.weights)) {
    if (!dst.weights[vi]) dst.weights[vi] = {};
    for (const [b, v] of Object.entries(w)) {
      const cur = dst.weights[vi][b] ?? 0;
      dst.weights[vi][b] = +(cur + v * src.opacity).toFixed(6);
      if (dst.weights[vi][b] > 1) dst.weights[vi][b] = 1;
      if (dst.weights[vi][b] <= 0) delete dst.weights[vi][b];
    }
    if (Object.keys(dst.weights[vi]).length === 0) delete dst.weights[vi];
  }
  out.layers = out.layers.filter((l) => l.id !== sourceId);
  return { stack: out, mergedInto: dst.name, removedLayer: src.name };
}

// ---------------------------------------------------------------- evaluate ---
// evaluateLayers(stack, opts): gộp base + các lớp đang bật thành weightData
// mới (không flatten — chỉ tính toán). opts: {autoNormalize=true,
//   maxInfluences=4}. Trả weightData (kiểu module 28).
export function evaluateLayers(stack, opts = {}) {
  if (!stack || !stack.base) throw new Error('evaluateLayers: stack phải tạo bằng createWeightLayers.');
  const out = cloneWeightData(stack.base);
  const maxInf = opts.maxInfluences ?? MAX_INFLUENCES_DEFAULT;
  for (const layer of stack.layers) {
    if (!layer.enabled) continue;
    const op = clamp(layer.opacity ?? 1, 0, 1);
    if (op <= 0) continue;
    for (const [vi, w] of Object.entries(layer.weights)) {
      if (!out.weights[vi]) out.weights[vi] = {};
      for (const [b, v] of Object.entries(w)) {
        const cur = out.weights[vi][b] ?? 0;
        const nv = layer.blend === 'add'
          ? clamp(cur + v * op, 0, 1)
          : cur * (1 - op) + v * op;
        if (nv <= 0) delete out.weights[vi][b];
        else out.weights[vi][b] = +nv.toFixed(6);
      }
      if (Object.keys(out.weights[vi]).length === 0) delete out.weights[vi];
    }
  }
  if (opts.autoNormalize !== false) {
    for (let vi = 0; vi < out.positions.length; vi++) {
      if (out.weights[String(vi)]) normalizeVertexWeights(out.weights, vi, maxInf);
    }
  }
  return out;
}

// ----------------------------------------------------------------- flatten ---
// flattenLayers(stack, opts): gộp toàn bộ lớp đang bật thành 1 bộ weight
// duy nhất + đo sai số do cắt influence/prune.
// opts: {maxInfluences=4, pruneThreshold=0, autoNormalize=true}.
// Trả {data, report:{maxError, meanError, droppedInfluences,
//   prunedInfluences, flattenedLayers, maxSumError}} — maxError/meanError so
// với evaluateLayers (không cắt): = 0 khi không cắt gì.
export function flattenLayers(stack, opts = {}) {
  if (!stack || !stack.base) throw new Error('flattenLayers: stack phải tạo bằng createWeightLayers.');
  const live = evaluateLayers(stack, { autoNormalize: opts.autoNormalize, maxInfluences: opts.maxInfluences });
  const out = cloneWeightData(live);
  const maxInf = opts.maxInfluences ?? MAX_INFLUENCES_DEFAULT;
  const pruneThreshold = opts.pruneThreshold ?? 0;
  if (!(pruneThreshold >= 0 && pruneThreshold < 1)) throw new Error('flattenLayers: pruneThreshold phải trong [0, 1).');
  let dropped = 0; let pruned = 0;
  for (const [vi, w] of Object.entries(out.weights)) {
    const entries = Object.entries(w).sort((a, b) => b[1] - a[1]);
    let kept = entries;
    if (entries.length > maxInf) {
      dropped += entries.length - maxInf;
      kept = entries.slice(0, maxInf);
    }
    if (pruneThreshold > 0) {
      const before = kept.length;
      kept = kept.filter(([, v]) => v >= pruneThreshold);
      pruned += before - kept.length;
    }
    out.weights[vi] = Object.fromEntries(kept);
    if (Object.keys(out.weights[vi]).length === 0) delete out.weights[vi];
    else if (opts.autoNormalize !== false) normalizeVertexWeights(out.weights, +vi, maxInf);
  }
  // Sai số flatten so với live (chỉ do cắt/prune + normalize lại).
  let maxError = 0; let sumError = 0; let pairs = 0;
  for (let vi = 0; vi < live.positions.length; vi++) {
    const wl = live.weights?.[String(vi)] || {};
    const wf = out.weights?.[String(vi)] || {};
    const bones = new Set([...Object.keys(wl), ...Object.keys(wf)]);
    for (const b of bones) {
      const err = Math.abs((wf[b] ?? 0) - (wl[b] ?? 0));
      maxError = Math.max(maxError, err); sumError += err; pairs += 1;
    }
  }
  let maxSumError = 0;
  for (let vi = 0; vi < out.positions.length; vi++) {
    const s = weightSum(out.weights, vi);
    if (s > 1e-9) maxSumError = Math.max(maxSumError, Math.abs(s - 1));
  }
  return {
    data: out,
    report: {
      flattenedLayers: stack.layers.filter((l) => l.enabled).length,
      totalLayers: stack.layers.length,
      maxError: +maxError.toFixed(6),
      meanError: pairs ? +(sumError / pairs).toFixed(6) : 0,
      droppedInfluences: dropped,
      prunedInfluences: pruned,
      maxSumError: +maxSumError.toFixed(6),
    },
  };
}

// ---------------------------------------------------------------- summary ---
// layerSummary(stack): tổng quan stack — tên, trạng thái, số đỉnh ghi, opacity.
export function layerSummary(stack) {
  if (!stack || !stack.base) throw new Error('layerSummary: stack phải tạo bằng createWeightLayers.');
  return {
    baseVertices: Object.keys(stack.base.weights || {}).length,
    layerCount: stack.layers.length,
    enabledCount: stack.layers.filter((l) => l.enabled).length,
    lockedCount: stack.layers.filter((l) => l.locked).length,
    layers: stack.layers.map((l) => ({
      id: l.id, name: l.name, enabled: l.enabled, locked: l.locked,
      opacity: l.opacity, blend: l.blend,
      vertices: Object.keys(l.weights || {}).length,
      influences: Object.values(l.weights || {}).reduce((s, w) => s + Object.keys(w).length, 0),
    })),
  };
}
// layerWeightAt(stack, layerId, vertexIndex, bone): đọc weight 1 lớp (0 nếu trống).
export function layerWeightAt(stack, layerId, vertexIndex, bone) {
  const layer = findLayer(stack, layerId);
  return layer.weights?.[String(vertexIndex)]?.[bone] ?? 0;
}
