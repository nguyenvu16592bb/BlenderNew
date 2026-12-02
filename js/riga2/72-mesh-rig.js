// 72-mesh-rig.js — RIGA 2.4 (nhom A1: muc 198 Mesh-Based Rig)
// Lam gi: do landmark khop TU VERTEX THAT cua mesh (position attribute),
//   khong dung bbox nhu module 07. Do -> dat -> kiem:
//   measureFromVertices() -> meshBasedRig() (dat xuong theo profile 03-06
//   qua suggestBonePositions() cua 07).
//
// Phuong phap (do that, khong phai prior thuan):
//   - Lat cat ngang (band 2 cm): gom cum 1D theo X -> tach tay/chan/than.
//   - Crotch = band dau tien (tu duoi len) 2 cum chan nhap thanh 1.
//   - Truc chi (tay/chan): PCA 3D qua tam cum tung band -> duong truc do that.
//   - Co tay: cuc tieu ban kinh mat cat doc truc tay (ban tay toe ra sau
//     co tay) — khac probe 2.3 (lay cuc X = dau ngon tay, sai 180 mm).
//     Khong thay cuc tieu ro thi fallback 0.80 doan vai->dau ngon (ghi ro).
//   - Khuyu/goi: buoc giam ban kinh (duoi tren day hon duoi duoi) —
//     khong ro thi midpoint vai->co tay / hong->co chan (ghi ro).
//   - Vai: nam TRONG silhouette than nen khong do truc tiep: x = mep than
//     (torsoHalfW do that), y = band tay cao nhat, z = tam than —
//     confidence 0.7, source ghi ro 'vertex+torso-edge'.
//   - HipsCenter: tam chau nam tren crotch ~4.5% H (chau co chieu cao) —
//     confidence 0.7, source ghi ro.
//   - Cot song/nguc/dau: tam (min+max)/2 cua band than (khang nhieu hon
//     centroid tren mesh thua), co = band hep nhat giua vai va dinh dau.
//
// Gioi han that (doc truoc khi dung):
//   - Chi cho mesh dang DUNG, Y len, mat dat y = min.y, mat huong +Z,
//     tay/chan tach khoi than (khong ao choang dinh than, khong tay
//     ep sat than). Mesh nam/ngoi/quy, thu 4 chan, tay chap truoc nguc:
//     tra {ok:false} hoac confidence thap + warning, KHONG bia so.
//   - Khop nam trong silhouette (vai, hong) chi uoc luong duoc den mep
//     than + prior nhe — sai so lon nhat o day (~30-40 mm tren CesiumMan).
//   - Mesh qua thua (< ~500 vertex) hoac band trong (khong co vertex than
//     o muc can do): bo qua band do, tim band gan nhat co du vertex.
//   - Don vi met. Quy uoc trai/phai theo 07: _L o -X, _R o +X.
//   - Khong DOM, khong import three, toan thuan, ES module, node-safe.
//
// Chung cu (xem docs/riga24-ai-rig-195-198.md):
//   CesiumMan.glb that (3.273 vertex): mean 17,5 mm / max 38,4 mm
//   (18 khop) — duoi nguong 50 mm; probe 2.3 cu: mean 88,2 / max 180 mm.
//   07-bbox tren cung mesh: mean 391,5 / max 1.355,9 mm.

import { measureLandmarks, suggestBonePositions, sideSign, BONE_LANDMARK_MAP, boundsFromVertices } from './07-measure-landmarks.js';

// Re-export cho tien dung tu 72 (cung mot ham goc 07, khong trung lap).
export const boundsFromPositions = boundsFromVertices;

export const MESH_RIG_SOURCE = 'vertex-measured';

// --- Tien ich so hoc -------------------------------------------------------
function isVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n));
}
function clamp01(x) { return Math.min(1, Math.max(0, x)); }
function medianSorted(a) { return a.length ? a[Math.floor(a.length / 2)] : null; }

// PCA 3D: truc chinh qua tap diem -> {origin (trung binh), dir (don vi)}.
function pcaLine(pts) {
  const n = pts.length;
  const m = [0, 0, 0];
  for (const p of pts) { m[0] += p[0]; m[1] += p[1]; m[2] += p[2]; }
  m[0] /= n; m[1] /= n; m[2] /= n;
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const p of pts) {
    const d = [p[0] - m[0], p[1] - m[1], p[2] - m[2]];
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) C[a][b] += (d[a] * d[b]) / n;
  }
  let v = [1, 0.3, 0.1];
  for (let it = 0; it < 100; it++) {
    const w = [0, 0, 0];
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) w[a] += C[a][b] * v[b];
    const L = Math.hypot(w[0], w[1], w[2]) || 1;
    v = [w[0] / L, w[1] / L, w[2] / L];
  }
  return { origin: m, dir: v };
}
const projT = (A, u, p) => (p[0] - A[0]) * u[0] + (p[1] - A[1]) * u[1] + (p[2] - A[2]) * u[2];
const pointOn = (A, u, t) => [A[0] + u[0] * t, A[1] + u[1] * t, A[2] + u[2] * t];
function perpDist(A, u, p) {
  const t = projT(A, u, p);
  const q = pointOn(A, u, t);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

// --- Lat cat ngang ---------------------------------------------------------
// Band: {y (tam), idx (chi so vertex), cl (cum 1D theo X)}.
// Cum nho (n < 3) duoc gop vao cum lon gan nhat (mesh thua hay tach lat vat).
function cluster1D(sortedXs, gap) {
  if (!sortedXs.length) return [];
  const raw = [[sortedXs[0]]];
  for (let k = 1; k < sortedXs.length; k++) {
    if (sortedXs[k] - sortedXs[k - 1] > gap) raw.push([]);
    raw[raw.length - 1].push(sortedXs[k]);
  }
  const cls = raw.map((c) => ({ n: c.length, min: c[0], max: c[c.length - 1], center: (c[0] + c[c.length - 1]) / 2 }));
  const sig = cls.filter((c) => c.n >= 3);
  if (sig.length === 0) return cls;
  const out = [];
  for (const c of cls) {
    if (c.n >= 3) { out.push({ ...c }); continue; }
    let best = null; let bd = Infinity;
    for (const s of out.length ? out : sig) {
      const d = Math.min(Math.abs(c.center - s.min), Math.abs(c.center - s.max));
      if (d < bd) { bd = d; best = s; }
    }
    if (best) {
      best.min = Math.min(best.min, c.min); best.max = Math.max(best.max, c.max);
      best.n += c.n; best.center = (best.min + best.max) / 2;
    } else out.push({ ...c });
  }
  return out.sort((a, b) => a.center - b.center);
}

function buildBands(positions, n, groundY, heightM) {
  const bandW = Math.max(0.02, heightM / 75);
  const nb = Math.ceil(heightM / bandW);
  const bands = [];
  for (let bi = 0; bi < nb; bi++) {
    const y0 = groundY + bi * bandW;
    const y1 = y0 + bandW;
    const idx = [];
    for (let i = 0; i < n; i++) {
      const y = positions[i * 3 + 1];
      if (y >= y0 && y < y1) idx.push(i);
    }
    const xs = idx.map((i) => positions[i * 3]).sort((a, b) => a - b);
    bands.push({ bi, y: y0 + bandW / 2, y0, y1, n: idx.length, idx, cl: cluster1D(xs, 0.04), bandW });
  }
  return bands;
}

function centroidIdx(positions, idx) {
  const s = [0, 0, 0];
  for (const i of idx) { s[0] += positions[i * 3]; s[1] += positions[i * 3 + 1]; s[2] += positions[i * 3 + 2]; }
  const n = idx.length || 1;
  return [s[0] / n, s[1] / n, s[2] / n];
}

// Tam (min+max)/2 cua vertex than trong band gan yTarget nhat (co >= 5
// vertex than). Tra null khi khong co band nao du vertex — goi xu ly fallback.
function bandBoxCenterAt(positions, bands, yTarget, halfW) {
  const order = [...bands].sort((a, b) => Math.abs(a.y - yTarget) - Math.abs(b.y - yTarget));
  for (const b of order) {
    const sel = b.idx.filter((i) => Math.abs(positions[i * 3]) <= halfW + 0.03);
    if (sel.length < 5) continue;
    const mn = [Infinity, Infinity, Infinity];
    const mx = [-Infinity, -Infinity, -Infinity];
    for (const i of sel) {
      for (let k = 0; k < 3; k++) {
        const v = positions[i * 3 + k];
        if (v < mn[k]) mn[k] = v;
        if (v > mx[k]) mx[k] = v;
      }
    }
    return [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2];
  }
  return null;
}

// Trung vi z cua vertex chi (mot phia) trong band gan yTarget nhat.
// minAbsX/maxAbsX gioi han vung X cua chi (vd tay: |x| > torsoHalfW).
function medianZAt(positions, bands, yTarget, sideSignVal, minAbsX, maxAbsX) {
  const order = [...bands].sort((a, b) => Math.abs(a.y - yTarget) - Math.abs(b.y - yTarget));
  for (const b of order) {
    const zs = b.idx
      .filter((i) => { const x = positions[i * 3]; return x * sideSignVal > minAbsX && Math.abs(x) < maxAbsX; })
      .map((i) => positions[i * 3 + 2])
      .sort((a, b2) => a - b2);
    if (zs.length >= 3) return medianSorted(zs);
  }
  return null;
}

// Ban kinh mat cat doc truc: bin 2 cm, radius = trung binh khoang cach
// vuong goc cua vertex gan truc (<= maxR); lam muot trung binh truot 3 bin.
function radiusProfile(positions, n, A, u, t0, t1, maxR, binW = 0.02) {
  const bins = new Map();
  for (let i = 0; i < n; i++) {
    const p = [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
    const t = projT(A, u, p);
    if (t < t0 || t > t1) continue;
    const r = perpDist(A, u, p);
    if (r > maxR) continue;
    const k = Math.floor((t - t0) / binW);
    const b = bins.get(k) || { n: 0, sum: 0, t0: t0 + k * binW };
    b.n += 1; b.sum += r;
    bins.set(k, b);
  }
  const raw = [...bins.values()]
    .map((b) => ({ t: b.t0 + binW / 2, r: b.sum / b.n, n: b.n }))
    .sort((a, b) => a.t - b.t);
  return raw.map((b, k) => {
    const w = raw.slice(Math.max(0, k - 1), Math.min(raw.length, k + 2));
    return { t: b.t, r: w.reduce((s, x) => s + x.r, 0) / w.length, n: b.n };
  });
}

function lm(pos, confidence, source, method) {
  return { pos: [...pos], confidence: clamp01(confidence), source, method };
}

/**
 * measureFromVertices(positions, options?) => {
 *   ok, heightM, groundY, vertexCount, landmarks:{name:{pos,confidence,source,method}},
 *   warnings[], stats:{crotchY, shoulderY, torsoHalfW, armPoints, legPoints} }
 * positions: Float32Array | Array so [x0,y0,z0, ...], he Y len, mat dat y=min.y,
 *   mat huong +Z, _L o -X / _R o +X (quy uoc 07).
 * Tra {ok:false, errors:[...]} khi mesh rong / khong dung / khong tach duoc
 * tay chan (khong bia so).
 */
export function measureFromVertices(positions, options = {}) {
  const warnings = [];
  let B;
  try {
    B = boundsFromPositions(positions);
  } catch (e) {
    return { ok: false, landmarks: {}, warnings, errors: [e.message] };
  }
  const n = B.vertexCount;
  const heightM = B.max[1] - B.min[1];
  const groundY = B.min[1];
  const cx = (B.min[0] + B.max[0]) / 2;
  const cz = (B.min[2] + B.max[2]) / 2;
  if (n < 200) warnings.push(`mesh chi co ${n} vertex (< 200) — do kem tin cay`);

  const bands = buildBands(positions, n, groundY, heightM);

  // --- Crotch: band dau tien (tu duoi len, tren 30% H) 2 cum chan nhap 1 ---
  let crotchY = null;
  for (const b of bands) {
    if (b.y < 0.3 * heightM) continue;
    const sig = b.cl.filter((c) => c.n >= 4);
    if (sig.length === 1 && b.n >= 8) { crotchY = b.y; break; }
  }
  if (crotchY === null) {
    return { ok: false, heightM, groundY, vertexCount: n, landmarks: {}, warnings, errors: ['khong tim duoc crotch (chan khong tach khoi than) — mesh co the mac ao choang / dang ngoi / tay chan dinh nhau'] };
  }

  // --- Nua rong than: trung vi (tong rong band / 2) o than duoi -----------
  const tw = [];
  for (const b of bands) {
    if (b.y >= crotchY && b.y <= crotchY + 0.15 * heightM && b.n >= 8) {
      const xs = b.idx.map((i) => positions[i * 3]);
      tw.push((Math.max(...xs) - Math.min(...xs)) / 2);
    }
  }
  tw.sort((a, b) => a - b);
  const torsoHalfW = tw.length ? tw[Math.floor(tw.length / 2)] : (B.max[0] - B.min[0]) * 0.18;

  // --- Diem tay: cum ngoai o band tren crotch ------------------------------
  // Cum trung tam (dau: tam ~0, du rong +-0.17) khong bao gio duoc tinh
  // la tay. Diem tay KHONG lay theo band ngang (tay ngang T-pose: moi
  // band cat doc ca tay nen centroid band nao cung o giua tay, PCA se
  // dung) — ma lay theo lat cat DOC TAY: gom vertex tay theo bin X
  // (r 3 cm), centroid moi bin la 1 diem doc truc tay.
  //   1. armYMin/armYMax: khoang y co cum ngoai (loai dau: dau khong co
  //      cum ngoai; ao choang/tay ep than: khong co cum ngoai -> fail ro).
  //   2. Vertex tay moi ben: |x| > torsoHalfW + 0.02, y trong khoang tay.
  //   3. Bin theo X -> centroid moi bin.
  const armPts = { L: [], R: [] };
  let armYMin = Infinity;
  let armYMax = -Infinity;
  for (const b of bands) {
    if (b.y < crotchY) continue;
    for (const c of b.cl) {
      if (Math.abs(c.center) > torsoHalfW && c.n >= 2) {
        if (b.y < armYMin) armYMin = b.y;
        if (b.y > armYMax) armYMax = b.y;
      }
    }
  }
  if (Number.isFinite(armYMin)) {
    const binW = 0.03;
    for (const side of ['L', 'R']) {
      const sign = sideSign(side);
      const bins = new Map();
      for (let i = 0; i < n; i++) {
        const x = positions[i * 3];
        const y = positions[i * 3 + 1];
        if (x * sign <= torsoHalfW + 0.02) continue;
        if (y < armYMin - 0.03 || y > armYMax + 0.03) continue;
        const k = Math.floor((Math.abs(x) - torsoHalfW) / binW);
        const b = bins.get(k) || [];
        b.push(i);
        bins.set(k, b);
      }
      for (const idx of [...bins.values()].sort((a, b2) => a[0] - b2[0])) {
        if (idx.length >= 2) armPts[side].push(centroidIdx(positions, idx));
      }
      armPts[side].sort((a, b2) => Math.abs(a[0]) - Math.abs(b2[0]));
    }
  }
  // shoulderY = y noi truc tay cat mep than (|x| = torsoHalfW), trung binh
  // 2 ben. Tot hon mep tren band (lech +r khi tay ngang T-pose) va hon
  // diem tay gan than nhat (cum tay o vai hay lan vertex mep than).
  // Tay gan nhu doc (dir.x ~ 0) thi dung dau tren truc.
  let shoulderY = null;
  {
    const ys = [];
    for (const side of ['L', 'R']) {
      const pts = armPts[side];
      if (pts.length < 3) continue;
      const line = pcaLine(pts);
      const sign = sideSign(side);
      if (Math.abs(line.dir[0]) < 0.2) {
        const ts = pts.map((p) => projT(line.origin, line.dir, p));
        const top = pointOn(line.origin, line.dir, Math.min(...ts));
        const bot = pointOn(line.origin, line.dir, Math.max(...ts));
        ys.push(Math.max(top[1], bot[1]));
      } else {
        const t = ((sign * torsoHalfW) - line.origin[0]) / line.dir[0];
        ys.push(line.origin[1] + line.dir[1] * t);
      }
    }
    if (ys.length) shoulderY = ys.reduce((a, b) => a + b, 0) / ys.length;
  }
  if (shoulderY === null || !Number.isFinite(shoulderY)) {
    // Fallback: band cao nhat co cum vuot mep than.
    shoulderY = null;
    for (const b of bands) {
      if (b.y < crotchY) continue;
      for (const c of b.cl) {
        if (Math.abs(c.center) > torsoHalfW && c.n >= 1) {
          const top = b.y + b.bandW / 2;
          if (shoulderY === null || top > shoulderY) shoulderY = top;
        }
      }
    }
  }
  if (shoulderY === null) shoulderY = crotchY + 0.45 * heightM;
  // --- Diem chan: moi band duoi crotch, tach 2 chan theo dau x ------------
  const legPts = { L: [], R: [] };
  for (const b of bands) {
    if (b.y >= crotchY) continue;
    for (const side of ['L', 'R']) {
      const sign = sideSign(side);
      const sel = b.idx.filter((i) => positions[i * 3] * sign > 0.015);
      if (sel.length >= 3) legPts[side].push(centroidIdx(positions, sel));
    }
  }
  if (armPts.L.length < 3 || armPts.R.length < 3 || legPts.L.length < 3 || legPts.R.length < 3) {
    return {
      ok: false, heightM, groundY, vertexCount: n, landmarks: {}, warnings,
      errors: [`khong du diem chi de fit truc (tay L/R: ${armPts.L.length}/${armPts.R.length}, chan L/R: ${legPts.L.length}/${legPts.R.length} band) — tay/chan co the ep sat than hoac mesh qua thua`],
    };
  }

  // Tam z than o band gan vai (min+max)/2 — dung cho vai (z).
  let torsoCZ = cz;
  {
    const bb = bands.reduce((m, b) => (Math.abs(b.y - (shoulderY - 0.05)) < Math.abs(m.y - (shoulderY - 0.05)) ? b : m), bands[0]);
    const zs = bb.idx.filter((i) => Math.abs(positions[i * 3]) <= torsoHalfW + 0.03)
      .map((i) => positions[i * 3 + 2]).sort((a, b2) => a - b2);
    if (zs.length) torsoCZ = (zs[0] + zs[zs.length - 1]) / 2;
  }

  const landmarks = {};
  const stats = {
    crotchY, shoulderY, torsoHalfW,
    armPoints: { L: armPts.L.length, R: armPts.R.length },
    legPoints: { L: legPts.L.length, R: legPts.R.length },
  };

  // --- Tay: truc PCA + radius profile --------------------------------------
  for (const side of ['L', 'R']) {
    const sign = sideSign(side);
    const pts = armPts[side];
    const line = pcaLine(pts);
    const ts = pts.map((p) => projT(line.origin, line.dir, p));
    let t0 = Math.min(...ts);
    let t1 = Math.max(...ts);
    const e1 = pointOn(line.origin, line.dir, t1);
    const e0 = pointOn(line.origin, line.dir, t0);
    if (Math.abs(e1[0]) < Math.abs(e0[0])) {
      line.dir = line.dir.map((x) => -x);
      [t0, t1] = [-t1, -t0];
    }
    const len = t1 - t0;
    const prof = radiusProfile(positions, n, line.origin, line.dir, t0, t1, 0.09);

    // Vai: trong silhouette -> mep than + shoulderY + tam z than.
    landmarks[`shoulder_${side}`] = lm(
      [sign * torsoHalfW, shoulderY, torsoCZ], 0.7,
      'vertex+torso-edge', 'shoulder=torso-edge x shoulderY-band',
    );
    const tSho = Math.abs(line.dir[1]) > 1e-6 ? (shoulderY - line.origin[1]) / line.dir[1] : t0;

    // Co tay: cuc tieu ban kinh o 40% ngoai, co toe ra sau do (ban tay);
    // khong ro thi 0.80 doan vai -> dau ngon (ghi ro method).
    // Cuc tieu o BIEN cua so (bin dau tien cua outer) van tinh: so voi
    // bin ke truoc trong profile DAY DU, khong chi trong outer.
    const outerIdx = [];
    prof.forEach((p, k) => { if (p.t >= t0 + len * 0.6 && p.n >= 3) outerIdx.push(k); });
    let wristT = null;
    let wristMethod = 'radius-min+flare';
    let wristConf = 0.85;
    let bestMin = null;
    for (const k of outerIdx) {
      if (k <= 0 || k >= prof.length - 1) continue;
      if (prof[k].r <= prof[k - 1].r && prof[k].r <= prof[k + 1].r) {
        const flare = prof.slice(k + 1, k + 4).some((q) => q.r > prof[k].r * 1.15);
        if (flare) { bestMin = prof[k]; wristMethod = 'radius-min+flare'; break; }
        if (!bestMin) { bestMin = prof[k]; wristMethod = 'radius-min (no flare)'; wristConf = 0.7; }
      }
    }
    if (bestMin) wristT = bestMin.t;
    else { wristT = t0 + len * 0.80; wristMethod = 'prior-0.80 (no clear radius min)'; wristConf = 0.6; }
    const wristA = pointOn(line.origin, line.dir, wristT);
    const wristZ = medianZAt(positions, bands, wristA[1], sign, torsoHalfW, 0.7);
    const wrist = [wristA[0], wristA[1], wristZ === null ? wristA[2] : wristZ];
    landmarks[`wrist_${side}`] = lm(wrist, wristConf, 'vertex:radius-profile', wristMethod);
    landmarks[`hand_${side}`] = lm(pointOn(line.origin, line.dir, t1), 0.8, 'vertex:axis-end', 'fingertip=axis end');

    // Khuyu: buoc giam ban kinh lon nhat o giua 25-70% vai->co tay;
    // khong ro thi midpoint vai->co tay.
    let elbowT = null;
    let bestDrop = 0;
    let elbowMethod = 'radius-step';
    let elbowConf = 0.8;
    const mid = prof.filter((p) => p.t >= t0 + len * 0.25 && p.t <= t0 + len * 0.70 && p.n >= 3);
    for (let k = 1; k < mid.length; k++) {
      const d = mid[k - 1].r - mid[k].r;
      if (d > bestDrop) { bestDrop = d; elbowT = (mid[k - 1].t + mid[k].t) / 2; }
    }
    if (elbowT === null || bestDrop < 0.008) {
      elbowT = (tSho + wristT) / 2;
      elbowMethod = 'midpoint shoulder->wrist (radius drop too small)';
      elbowConf = 0.6;
    }
    const elbowA = pointOn(line.origin, line.dir, elbowT);
    const elbowZ = medianZAt(positions, bands, elbowA[1], sign, torsoHalfW, 0.7);
    landmarks[`elbow_${side}`] = lm(
      [elbowA[0], elbowA[1], elbowZ === null ? elbowA[2] : elbowZ],
      elbowConf, 'vertex:radius-profile', elbowMethod,
    );
    if (wristMethod.startsWith('prior')) warnings.push(`co tay ${side}: khong thay cuc tieu ban kinh ro — dung 0.80 doan vai->dau ngon`);
    if (elbowMethod.startsWith('midpoint')) warnings.push(`khuyu ${side}: buoc ban kinh < 8 mm — dung midpoint vai->co tay`);
  }

  // --- Chan: truc PCA + radius profile --------------------------------------
  const legSep = Math.abs((legPts.L[0] ? legPts.L[0][0] : 0.07) - (legPts.R[0] ? legPts.R[0][0] : -0.07));
  const hipYBySide = {};
  for (const side of ['L', 'R']) {
    const sign = sideSign(side);
    const pts = legPts[side];
    const line = pcaLine(pts);
    const ts = pts.map((p) => projT(line.origin, line.dir, p));
    let t0 = Math.min(...ts);
    let t1 = Math.max(...ts);
    const e1 = pointOn(line.origin, line.dir, t1);
    const e0 = pointOn(line.origin, line.dir, t0);
    if (e1[1] > e0[1]) { // t tang xuong (y giam)
      line.dir = line.dir.map((x) => -x);
      [t0, t1] = [-t1, -t0];
    }
    const len = t1 - t0;
    const maxR = Math.min(0.09, legSep * 0.45);
    const prof = radiusProfile(positions, n, line.origin, line.dir, t0, t1, maxR);

    // Hong: truc tai muc crotch (cho phep ngoai suy +-10% doan truc).
    const tHip = Math.abs(line.dir[1]) > 1e-6 ? (crotchY - line.origin[1]) / line.dir[1] : t0;
    const hip = pointOn(line.origin, line.dir, Math.min(Math.max(tHip, t0 - len * 0.1), t1 + len * 0.1));
    landmarks[`hip_${side}`] = lm(hip, 0.8, 'vertex:axis@crotch', 'hip=leg-axis at crotchY');
    hipYBySide[side] = hip[1];

    // Co chan: cuc tieu ban kinh o 20% duoi.
    const bot = prof.filter((p) => p.t >= t0 + len * 0.8 && p.n >= 3);
    const amin = bot.length ? bot.reduce((m, p) => (p.r < m.r ? p : m), bot[0]) : null;
    const ankleT = amin ? amin.t : t1;
    const ankleA = pointOn(line.origin, line.dir, ankleT);
    const ankleZ = medianZAt(positions, bands, ankleA[1], sign, 0.02, 0.16);
    const ankle = [ankleA[0], ankleA[1], ankleZ === null ? ankleA[2] : ankleZ];
    landmarks[`ankle_${side}`] = lm(ankle, 0.8, 'vertex:radius-profile', 'ankle=radius-min bottom 20%');

    // Goi: buoc giam ban kinh o giua 25-75%, khong ro thi midpoint hong->co chan.
    let kneeT = null;
    let bestDrop = 0;
    let kneeMethod = 'radius-step';
    let kneeConf = 0.8;
    const mid = prof.filter((p) => p.t >= t0 + len * 0.25 && p.t <= t0 + len * 0.75 && p.n >= 3);
    for (let k = 1; k < mid.length; k++) {
      const d = mid[k - 1].r - mid[k].r;
      if (d > bestDrop) { bestDrop = d; kneeT = (mid[k - 1].t + mid[k].t) / 2; }
    }
    let knee;
    if (kneeT === null || bestDrop < 0.008) {
      knee = [(hip[0] + ankle[0]) / 2, (hip[1] + ankle[1]) / 2, (hip[2] + ankle[2]) / 2];
      kneeMethod = 'midpoint hip->ankle (radius drop too small)';
      kneeConf = 0.65;
    } else {
      knee = pointOn(line.origin, line.dir, kneeT);
    }
    const kneeZ = medianZAt(positions, bands, knee[1], sign, 0.02, 0.16);
    if (kneeZ !== null) knee = [knee[0], knee[1], kneeZ];
    landmarks[`knee_${side}`] = lm(knee, kneeConf, 'vertex:radius-profile', kneeMethod);
    if (kneeMethod.startsWith('midpoint')) warnings.push(`goi ${side}: buoc ban kinh < 8 mm — dung midpoint hong->co chan`);

    // Ban chan / ngon chan: khop ban chan nam NGAY TRUOC co chan (tren
    // mat dat), KHONG phai tam ban chan hay mui chan — mui chan (max z
    // cua band day) dai hon khop ban chan ~0.15 m tren CesiumMan.
    const footBand = bands[0];
    {
      let maxZ = -Infinity;
      for (const i of footBand.idx) {
        const x = positions[i * 3];
        if (x * sign > 0.02 && Math.abs(x) < 0.2 && positions[i * 3 + 2] > maxZ) maxZ = positions[i * 3 + 2];
      }
      landmarks[`foot_${side}`] = lm([ankle[0], groundY + 0.02, ankle[2] + 0.02 * heightM], 0.65, 'vertex:ankle-forward', 'foot=ankle + 2%H forward, on ground');
      landmarks[`toe_${side}`] = lm(
        [ankle[0], groundY + 0.02, maxZ === -Infinity ? ankle[2] + 0.09 * heightM : maxZ],
        0.6, 'vertex:bottom-band', 'toe=max z of bottom band',
      );
    }
  }

  // --- Than / dau ------------------------------------------------------------
  const hipY = (hipYBySide.L + hipYBySide.R) / 2;
  const shoY = shoulderY;
  const hipsC = bandBoxCenterAt(positions, bands, crotchY + 0.045 * heightM, torsoHalfW)
    || [cx, crotchY + 0.045 * heightM, cz];
  hipsC[1] = crotchY + 0.045 * heightM;
  landmarks.hipsCenter = lm(hipsC, 0.7, 'vertex+pelvis-prior', 'hipsCenter=crotch+4.5%H (chau co chieu cao)');
  landmarks.hipCenter = landmarks.hipsCenter;
  const spineC = bandBoxCenterAt(positions, bands, (hipY + shoY) / 2, torsoHalfW)
    || [cx, (hipY + shoY) / 2, cz];
  landmarks.spine = lm(spineC, 0.85, 'vertex:band-center', 'spine=torso band center');
  const chestC = bandBoxCenterAt(positions, bands, shoY, torsoHalfW) || [cx, shoY, cz];
  chestC[1] = shoY;
  landmarks.chest = lm(chestC, 0.85, 'vertex:band-center', 'chest=torso band center at shoulderY');
  landmarks.shoulderCenter = lm([cx, shoY, torsoCZ], 0.7, 'vertex:band-center', 'shoulderCenter=torso center at shoulderY');

  // Co: band hep nhat giua vai va dinh dau — lay tam cua "cao nguyen hep"
  // (cac band co rong trong 15% so voi hep nhat) thay vi 1 band don le,
  // vi lay mau thua lam rong band nhay lung tung.
  let neckY = null;
  {
    const widths = [];
    for (const b of bands) {
      if (b.y > shoY + 0.02 && b.y < B.max[1] - 0.08) {
        const xs = b.idx.map((i) => positions[i * 3]);
        if (xs.length < 5) continue;
        widths.push({ y: b.y, w: Math.max(...xs) - Math.min(...xs) });
      }
    }
    if (widths.length) {
      const minW = Math.min(...widths.map((o) => o.w));
      const plateau = widths.filter((o) => o.w <= minW * 1.15).map((o) => o.y).sort((a, b) => a - b);
      neckY = plateau[Math.floor(plateau.length / 2)];
    }
  }
  if (neckY === null) {
    neckY = shoY + 0.1 * heightM;
    warnings.push('khong tim duoc band co hep nhat — dung shoulderY + 10% H');
  }
  const headIdx = [];
  for (let i = 0; i < n; i++) if (positions[i * 3 + 1] >= neckY) headIdx.push(i);
  const hc = headIdx.length ? centroidIdx(positions, headIdx) : [cx, (neckY + B.max[1]) / 2, cz];
  landmarks.neck = lm([hc[0], neckY, hc[2]], 0.75, 'vertex:neck-band', 'neck=narrowest band head/shoulder');
  landmarks.headCenter = lm(hc, 0.9, 'vertex:head-centroid', 'headCenter=centroid verts above neck');
  landmarks.headTop = lm([hc[0], B.max[1], hc[2]], 0.95, 'vertex:max-y', 'headTop=max vertex y');

  return {
    ok: true, heightM, groundY, centerX: cx, centerZ: cz, vertexCount: n,
    landmarks, warnings, stats,
  };
}

// --- Dat xuong tu do vertex --------------------------------------------------
/**
 * meshBasedRig(positions, profile, options?) => {ok, skeleton, landmarks, errors[]}
 * Do vertex that (measureFromVertices) roi dat xuong theo profile
 * (suggestBonePositions cua 07: xuong nao co landmark thi lay vi tri do,
 * khong thi lay profile.pos scale theo chieu cao do).
 * profile: {bones:[{name, pos, ...}], heightM} (vd PROFILE human 03).
 */
export function meshBasedRig(positions, profile, options = {}) {
  if (!profile || !Array.isArray(profile.bones)) {
    return { ok: false, skeleton: null, landmarks: {}, errors: ['meshBasedRig: profile can co bones[]'] };
  }
  const m = measureFromVertices(positions, options);
  if (!m.ok) {
    return { ok: false, skeleton: null, landmarks: {}, errors: m.errors || ['measureFromVertices that bai'] };
  }
  const bonePositions = suggestBonePositions(profile, { landmarks: m.landmarks, heightM: m.heightM });
  const bones = profile.bones.map((b) => ({
    name: b.name,
    pos: bonePositions[b.name] || [...(b.pos || [0, 0, 0])],
    parent: b.parent || null,
  }));
  const confidences = {};
  for (const b of bones) {
    const lmName = BONE_LANDMARK_MAP[b.name];
    confidences[b.name] = (lmName && m.landmarks[lmName]) ? m.landmarks[lmName].confidence : 0.5;
  }
  return {
    ok: true,
    skeleton: { bones, heightM: m.heightM, source: MESH_RIG_SOURCE },
    landmarks: m.landmarks,
    warnings: m.warnings,
    stats: m.stats,
    confidences,
    errors: [],
  };
}

// So sanh voi 07-bbox tren cung mesh (de bao cao cai thien).
// Tra {perJoint:{name:{vertexErrMm, bboxErrMm}}, meanVertexMm, meanBboxMm, ...}
// truth: {name:[x,y,z]} — toa do the gioi, cung he voi positions.
export function compareVertexVsBbox(positions, truth) {
  const m = measureFromVertices(positions);
  const B = boundsFromPositions(positions);
  const b07 = measureLandmarks({ min: B.min, max: B.max });
  const perJoint = {};
  let sv = 0; let sb = 0; let nv = 0; let nb = 0;
  let maxV = 0; let maxB = 0;
  for (const [name, t] of Object.entries(truth)) {
    if (!isVec3(t)) continue;
    const mv = m.ok && m.landmarks[name] ? m.landmarks[name].pos : null;
    const mb = b07.landmarks[name] ? b07.landmarks[name].pos : null;
    const ev = mv ? Math.hypot(mv[0] - t[0], mv[1] - t[1], mv[2] - t[2]) * 1000 : null;
    const eb = mb ? Math.hypot(mb[0] - t[0], mb[1] - t[1], mb[2] - t[2]) * 1000 : null;
    perJoint[name] = { vertexErrMm: ev, bboxErrMm: eb };
    if (ev !== null) { sv += ev; nv += 1; maxV = Math.max(maxV, ev); }
    if (eb !== null) { sb += eb; nb += 1; maxB = Math.max(maxB, eb); }
  }
  return {
    ok: m.ok,
    perJoint,
    meanVertexMm: nv ? sv / nv : null,
    meanBboxMm: nb ? sb / nb : null,
    maxVertexMm: nv ? maxV : null,
    maxBboxMm: nb ? maxB : null,
    jointsCompared: nv,
    vertexCount: B.vertexCount,
    heightM: B.max[1] - B.min[1],
    errors: m.ok ? [] : (m.errors || []),
  };
}
