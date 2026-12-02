// 107-mesh-tools.js — RIGA 2.4 CỬA SỔ MESH TOOLS (mở rộng tối đa)
//   (vuot ngoai 2.060 muc — FEATURE_MAP 2.060 giu nguyen; integrator noi UI sau;
//   file nay CHI LOGIC + khong sua Rigapro.html / FEATURE_MAP / README.)
// Lam gi: 8 nhom cong cu mesh tren mesh THUAN
//   {name?, vertices: [[x,y,z],...] (met), faces: [[a,b,c],...] (chi so dinh),
//    uvs?: [[u,v],...] (1 UV / dinh), materials?: [{name, textures?:
//    [{name, width, height, channels?}]}], faceMaterials?: [matIndex / mat],
//    visible?: true}. Chap nhan ca dang {positions, indices} cua module 69
//   (tu dong chuan hoa). Moi cong cu la 1 ham logic thuan, KHONG mutate input
//   (tra ban copy moi) + tra SO DO that truoc/sau de UI hien ngay.
//   1. Xem mesh — liet ke / chi tiet / an-hien / bounding box.
//   2. Don mesh — gop dinh trung / xoa mat 0 dien tich / xoa dinh mo coi /
//      sua normal nguoc / lap lo.
//   3. Tach/gop mesh — theo vat lieu / theo vung lien thong / mat da chon /
//      gop nhieu mesh thanh 1.
//   4. Toi uu mesh — decimate (do sai so hinh dang mm) / shading smooth-flat
//      (do goc normal) / toi uu UV (do dien tich dung) / kiem manifold.
//   5. Do mesh — the tich cm3 / dien tich cm2 / do day uoc tinh / doi xung /
//      kin-ho / so sanh 2 mesh (Hausdorff mm).
//   6. Sua UV — xem UV map / lat / xoay / scale / chong lan (%) / ngoai bien.
//   7. Material & texture — liet ke / doi material / bat-tat texture / do
//      dung luong texture uoc tinh.
//   8. Don het 1 lan — cleanAllMesh (tuan tu + tien trinh % + bang truoc/sau)
//      + exportMeshReport (text/JSON) + runAllMeshTools (chay het 8 nhom).
// Gioi han (noi truoc, khong giau):
//   - Decimate chi xoa mat co dien tich nho nhat truoc (khong collapse canh /
//     khong quadric) — sai so hinh dang do bang khoang cach dinh + tam mat
//     goc toi be mat sau giam (vertex-only Hausdorff se bao 0 khi chi mat
//     mat ma dinh van nam tren mat con lai — vi vay do ca tam mat).
//   - Fill holes lap lo bang fan tu dinh dau vong bien (lo phang); lo cong /
//     lo co dinh trong thi chi lap gan dung, khong bao dam be mat phang.
//   - Do day uoc tinh = 2*V/A (cong thuc tam phang) + canh nho nhat bbox de
//     doi chieu — khong phai do day that tung diem (can raycast 2 phia).
//   - UV chong lan do theo DIEN TICH tam giac UV (khong tinh phan giao nhau
//     cua 2 tam giac cung mat — 2 mat dung chung dinh UV thi tinh rieng).
//   - Khong doc/ghi file GLB/FBX, khong three, khong DOM o top-level.
//   - Don vi: met cho hinh hoc, mm khi ghi ro, cm3/cm2 cho the tich/dien tich.
// Cau truc cua so de integrator noi: MESH_TOOLS_WINDOW (cuoi file).

// --- Math core (ban sao cuc bo, khong import) ---------------------------------
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function scaleV(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function len(a) { return Math.hypot(a[0], a[1], a[2]); }
function dist(a, b) { return len(sub(a, b)); }
function norm(a) { const l = len(a); return l < 1e-12 ? [0, 0, 0] : scaleV(a, 1 / l); }
function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }
function deepCloneJson(v) { return JSON.parse(JSON.stringify(v)); }
function round6(x) { return +x.toFixed(6); }

// --- Chuan hoa mesh -------------------------------------------------------------
/**
 * normalizeMesh(mesh) — chap nhan {vertices, faces} hoac {positions, indices}
 * (flat indices -> faces tam giac). Tra dang chuan:
 * {name, vertices, faces, uvs, materials, faceMaterials, visible}.
 * Khong mutate input. Throw neu thieu dinh / chi so vuot pham vi.
 */
export function normalizeMesh(mesh) {
  if (!mesh || typeof mesh !== 'object') throw new Error('mesh-tools: can mesh object');
  let vertices = mesh.vertices ?? mesh.positions;
  if (!Array.isArray(vertices) || vertices.length === 0) {
    throw new Error('mesh-tools: mesh can vertices/positions khac rong');
  }
  vertices = vertices.map((v, i) => {
    if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite)) {
      throw new Error(`mesh-tools: vertex ${i} phai la [x,y,z] so huu han`);
    }
    return [...v];
  });
  let faces;
  if (Array.isArray(mesh.faces)) {
    faces = mesh.faces.map((f, i) => {
      if (!Array.isArray(f) || f.length < 3 || !f.every((x) => Number.isInteger(x))) {
        throw new Error(`mesh-tools: face ${i} phai la mang chi so dinh (>=3)`);
      }
      return [...f];
    });
  } else if (Array.isArray(mesh.indices)) {
    if (mesh.indices.length % 3 !== 0) throw new Error('mesh-tools: indices phai chia het cho 3');
    faces = [];
    for (let i = 0; i < mesh.indices.length; i += 3) faces.push([mesh.indices[i], mesh.indices[i + 1], mesh.indices[i + 2]]);
  } else {
    throw new Error('mesh-tools: mesh can faces hoac indices');
  }
  for (let i = 0; i < faces.length; i++) {
    for (const idx of faces[i]) {
      if (idx < 0 || idx >= vertices.length) throw new Error(`mesh-tools: face ${i} chi so ${idx} vuot ngoai ${vertices.length} dinh`);
    }
  }
  let uvs = null;
  if (mesh.uvs != null) {
    if (!Array.isArray(mesh.uvs) || mesh.uvs.length !== vertices.length) {
      throw new Error('mesh-tools: uvs phai la mang [u,v] dai bang so dinh');
    }
    uvs = mesh.uvs.map((uv, i) => {
      if (!Array.isArray(uv) || uv.length !== 2 || !uv.every(Number.isFinite)) {
        throw new Error(`mesh-tools: uv ${i} phai la [u,v] so huu han`);
      }
      return [...uv];
    });
  }
  const materials = Array.isArray(mesh.materials) ? deepCloneJson(mesh.materials) : [];
  let faceMaterials = null;
  if (mesh.faceMaterials != null) {
    if (!Array.isArray(mesh.faceMaterials) || mesh.faceMaterials.length !== faces.length) {
      throw new Error('mesh-tools: faceMaterials phai dai bang so mat');
    }
    faceMaterials = [...mesh.faceMaterials];
  }
  return {
    name: typeof mesh.name === 'string' && mesh.name !== '' ? mesh.name : 'mesh',
    vertices,
    faces,
    uvs,
    materials,
    faceMaterials,
    visible: mesh.visible !== false,
  };
}
export function cloneMesh(mesh) { return deepCloneJson(normalizeMesh(mesh)); }
/** triangulateFaces(faces) — fan-triangulate moi face n-gon thanh tam giac. */
export function triangulateFaces(faces) {
  const out = [];
  for (const f of faces) {
    for (let i = 1; i + 1 < f.length; i++) out.push([f[0], f[i], f[i + 1]]);
  }
  return out;
}
function faceTriangles(mesh) { return triangulateFaces(mesh.faces); }
function triArea3(a, b, c) { return len(cross(sub(b, a), sub(c, a))) / 2; }
function triNormal(a, b, c) { return norm(cross(sub(b, a), sub(c, a))); }
function triCentroid(a, b, c) { return [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]; }
/** edgeKey — key vo huong cho canh (a,b). */
function edgeKey(a, b) { return a < b ? `${a}_${b}` : `${b}_${a}`; }
/** edgeCounts(mesh) — Map key -> {count, faces:[i...], a, b}. */
export function edgeCounts(mesh) {
  const m = normalizeMesh(mesh);
  const map = new Map();
  const tris = faceTriangles(m);
  tris.forEach((t, fi) => {
    for (let k = 0; k < 3; k++) {
      const a = t[k], b = t[(k + 1) % 3];
      const key = edgeKey(a, b);
      if (!map.has(key)) map.set(key, { count: 0, faces: [], a: Math.min(a, b), b: Math.max(a, b) });
      const e = map.get(key);
      e.count++;
      e.faces.push(fi);
    }
  });
  return map;
}
/** closestPointOnTriangle(p, a, b, c) — diem gan nhat tren tam giac (Ericson). */
export function closestPointOnTriangle(p, a, b, c) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return [...a];
  const bp = sub(p, b);
  const d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return [...b];
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    return add(a, scaleV(ab, v));
  }
  const cp = sub(p, c);
  const d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return [...c];
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    return add(a, scaleV(ac, w));
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
    const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
    return add(b, scaleV(sub(c, b), w));
  }
  const denom = 1 / (va + vb + vc);
  const v = vb * denom, w = vc * denom;
  return add(a, add(scaleV(ab, v), scaleV(ac, w)));
}
function pointToMeshDistance(p, mesh) {
  const m = normalizeMesh(mesh);
  const tris = faceTriangles(m);
  let best = Infinity;
  for (const t of tris) {
    const q = closestPointOnTriangle(p, m.vertices[t[0]], m.vertices[t[1]], m.vertices[t[2]]);
    best = Math.min(best, dist(p, q));
  }
  return best;
}

// ===========================================================================
// 1. XEM MESH
// ===========================================================================
/**
 * listMeshes(scene) — scene: array mesh (hoac {meshes:[...]}).
 * Tra [{name, vertexCount, faceCount, uvCount, materialCount, materials,
 *   visible, index}]. Khong throw khi 1 mesh loi — ghi error vao muc do.
 */
export function listMeshes(scene) {
  const arr = Array.isArray(scene) ? scene : (scene && Array.isArray(scene.meshes) ? scene.meshes : null);
  if (!arr) throw new Error('listMeshes: scene phai la array mesh hoac {meshes:[...]}');
  return arr.map((raw, index) => {
    try {
      const m = normalizeMesh(raw);
      return {
        index, name: m.name, vertexCount: m.vertices.length, faceCount: m.faces.length,
        uvCount: m.uvs ? m.uvs.length : 0,
        materialCount: m.materials.length,
        materials: m.materials.map((x) => x.name || 'material'),
        visible: m.visible, error: null,
      };
    } catch (e) {
      return {
        index, name: (raw && raw.name) || `mesh_${index}`, vertexCount: 0, faceCount: 0,
        uvCount: 0, materialCount: 0, materials: [], visible: false, error: e.message,
      };
    }
  });
}
/** measureBoundingBox(mesh) — {min, max, size, center, diagonalM, volumeM3}. */
export function measureBoundingBox(mesh) {
  const m = normalizeMesh(mesh);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of m.vertices) {
    for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], p[i]); max[i] = Math.max(max[i], p[i]); }
  }
  const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  const center = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  return {
    min: min.map(round6), max: max.map(round6), size: size.map(round6),
    center: center.map(round6),
    diagonalM: round6(len(size)),
    volumeM3: round6(size[0] * size[1] * size[2]),
  };
}
/**
 * getMeshDetail(mesh) — thong tin chi tiet 1 mesh: dem + bbox + dien tich +
 * the tich + kin/khong kin + tam + do dai canh trung binh.
 */
export function getMeshDetail(mesh) {
  const m = normalizeMesh(mesh);
  const bbox = measureBoundingBox(m);
  const area = measureSurfaceArea(m);
  const vol = measureVolume(m);
  const closed = checkClosed(m);
  const centroid = [0, 0, 0];
  for (const p of m.vertices) { centroid[0] += p[0]; centroid[1] += p[1]; centroid[2] += p[2]; }
  for (let i = 0; i < 3; i++) centroid[i] /= m.vertices.length;
  let edgeLenSum = 0, edgeLenCount = 0;
  for (const e of edgeCounts(m).values()) {
    edgeLenSum += dist(m.vertices[e.a], m.vertices[e.b]);
    edgeLenCount++;
  }
  return {
    name: m.name,
    vertexCount: m.vertices.length,
    faceCount: m.faces.length,
    triangleCount: faceTriangles(m).length,
    uvCount: m.uvs ? m.uvs.length : 0,
    materialCount: m.materials.length,
    materials: m.materials.map((x) => x.name || 'material'),
    visible: m.visible,
    bbox,
    centroid: centroid.map(round6),
    surfaceAreaCm2: area.surfaceAreaCm2,
    volumeCm3: vol.volumeCm3,
    closed: closed.closed,
    watertight: closed.watertight,
    boundaryEdges: closed.boundaryEdges,
    nonManifoldEdges: closed.nonManifoldEdges,
    meanEdgeLengthMm: edgeLenCount ? +(edgeLenSum / edgeLenCount * 1000).toFixed(3) : 0,
    edgeCount: edgeLenCount,
  };
}
/**
 * setMeshVisible(scene, name, visible) — tra {scene (array moi), name,
 * visible, found}. Khong mutate scene goc.
 */
export function setMeshVisible(scene, name, visible) {
  const arr = Array.isArray(scene) ? scene : (scene && Array.isArray(scene.meshes) ? scene.meshes : null);
  if (!arr) throw new Error('setMeshVisible: scene phai la array mesh hoac {meshes:[...]}');
  let found = false;
  const next = arr.map((raw) => {
    const m = normalizeMesh(raw);
    if (m.name === name) { found = true; m.visible = !!visible; }
    return m;
  });
  return { scene: next, name, visible: !!visible, found };
}
/** toggleMeshVisible(scene, name) — dao trang thai an/hien 1 mesh. */
export function toggleMeshVisible(scene, name) {
  const arr = Array.isArray(scene) ? scene : (scene && Array.isArray(scene.meshes) ? scene.meshes : null);
  if (!arr) throw new Error('toggleMeshVisible: scene phai la array mesh hoac {meshes:[...]}');
  const cur = arr.map((r) => normalizeMesh(r)).find((m) => m.name === name);
  if (!cur) return { scene: arr.map((r) => normalizeMesh(r)), name, visible: null, found: false };
  return setMeshVisible(arr, name, !cur.visible);
}
/** setAllMeshesVisible(scene, visible) — an/hien toan bo scene. */
export function setAllMeshesVisible(scene, visible) {
  const arr = Array.isArray(scene) ? scene : (scene && Array.isArray(scene.meshes) ? scene.meshes : null);
  if (!arr) throw new Error('setAllMeshesVisible: scene phai la array mesh hoac {meshes:[...]}');
  const next = arr.map((raw) => { const m = normalizeMesh(raw); m.visible = !!visible; return m; });
  return { scene: next, visible: !!visible, count: next.length };
}

// ===========================================================================
// 2. DON MESH
// ===========================================================================
/**
 * mergeDuplicateVertices(mesh, thresholdM=1e-4) — gop dinh trung theo khoang
 * cach (grid hash theo threshold). Tra {mesh, beforeVertices, afterVertices,
 * removed, removedIndices, mapping (old->new)}.
 */
export function mergeDuplicateVertices(mesh, thresholdM = 1e-4) {
  const m = normalizeMesh(mesh);
  if (!(Number.isFinite(thresholdM) && thresholdM > 0)) throw new Error('mergeDuplicateVertices: thresholdM phai > 0');
  const cell = thresholdM;
  const grid = new Map();
  const mapping = new Array(m.vertices.length).fill(-1);
  const newVerts = [];
  const removedIndices = [];
  for (let i = 0; i < m.vertices.length; i++) {
    const p = m.vertices[i];
    const key = [Math.floor(p[0] / cell), Math.floor(p[1] / cell), Math.floor(p[2] / cell)];
    let found = -1;
    for (let dx = -1; dx <= 1 && found < 0; dx++) {
      for (let dy = -1; dy <= 1 && found < 0; dy++) {
        for (let dz = -1; dz <= 1 && found < 0; dz++) {
          const bucket = grid.get(`${key[0] + dx}_${key[1] + dy}_${key[2] + dz}`);
          if (!bucket) continue;
          for (const j of bucket) {
            if (dist(p, m.vertices[j]) <= thresholdM) { found = j; break; }
          }
        }
      }
    }
    if (found >= 0) {
      mapping[i] = mapping[found];
      removedIndices.push(i);
    } else {
      mapping[i] = newVerts.length;
      const k = `${key[0]}_${key[1]}_${key[2]}`;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(i);
      newVerts.push([...p]);
    }
  }
  const out = cloneMesh(m);
  out.vertices = newVerts;
  out.faces = m.faces.map((f) => f.map((idx) => mapping[idx]));
  if (out.uvs) out.uvs = newVerts.map((_, ni) => {
    const oldIdx = mapping.indexOf(ni);
    return [...m.uvs[oldIdx]];
  });
  return {
    mesh: out, beforeVertices: m.vertices.length, afterVertices: newVerts.length,
    removed: removedIndices.length, removedIndices, mapping,
  };
}
/**
 * removeDegenerateFaces(mesh, areaEpsM2=1e-12) — xoa mat 0 dien tich (mat co
 * dinh lap, hoac dien tich tam giac < eps). Tra {mesh, beforeFaces,
 * afterFaces, removed, removedFaces:[{face, reason}]}.
 */
export function removeDegenerateFaces(mesh, areaEpsM2 = 1e-12) {
  const m = normalizeMesh(mesh);
  const kept = [];
  const removedFaces = [];
  const keptFaceMaterials = [];
  m.faces.forEach((f, i) => {
    let reason = null;
    if (new Set(f).size !== f.length) reason = 'dinh lap trong mat';
    else {
      const tris = triangulateFaces([f]);
      let area = 0;
      for (const t of tris) area += triArea3(m.vertices[t[0]], m.vertices[t[1]], m.vertices[t[2]]);
      if (area < areaEpsM2) reason = `dien tich ${area} m2 < ${areaEpsM2}`;
    }
    if (reason) removedFaces.push({ face: i, indices: [...f], reason });
    else {
      kept.push([...f]);
      if (m.faceMaterials) keptFaceMaterials.push(m.faceMaterials[i]);
    }
  });
  const out = cloneMesh(m);
  out.faces = kept;
  if (m.faceMaterials) out.faceMaterials = keptFaceMaterials;
  return { mesh: out, beforeFaces: m.faces.length, afterFaces: kept.length, removed: removedFaces.length, removedFaces };
}
/**
 * removeOrphanVertices(mesh) — xoa dinh khong thuoc mat nao. Tra {mesh,
 * beforeVertices, afterVertices, removed, removedIndices, mapping}.
 */
export function removeOrphanVertices(mesh) {
  const m = normalizeMesh(mesh);
  const used = new Set();
  for (const f of m.faces) for (const idx of f) used.add(idx);
  const mapping = new Array(m.vertices.length).fill(-1);
  const newVerts = [];
  const removedIndices = [];
  m.vertices.forEach((p, i) => {
    if (used.has(i)) { mapping[i] = newVerts.length; newVerts.push([...p]); }
    else removedIndices.push(i);
  });
  const out = cloneMesh(m);
  out.vertices = newVerts;
  out.faces = m.faces.map((f) => f.map((idx) => mapping[idx]));
  if (out.uvs) out.uvs = newVerts.map((_, ni) => [...m.uvs[mapping.indexOf(ni)]]);
  return { mesh: out, beforeVertices: m.vertices.length, afterVertices: newVerts.length, removed: removedIndices.length, removedIndices, mapping };
}
/**
 * recalculateNormals(mesh) — lat lai mat co normal huong vao trong (so voi
 * trung binh cac dinh: normal phai huong RA khoi tam). Tra {mesh, normals
 * (per-face), flippedCount, flippedFaces, totalFaces}.
 * Luu y: dung cho mesh kin / gan kin; mesh mo thi tam la trung binh dinh.
 */
export function recalculateNormals(mesh) {
  const m = normalizeMesh(mesh);
  // Tam tham chieu = trung binh cac dinh (ben vung hon tam bbox khi co dinh
  // mo coi / dinh trung lech tam bbox).
  const center = [0, 0, 0];
  for (const p of m.vertices) { center[0] += p[0]; center[1] += p[1]; center[2] += p[2]; }
  for (let i = 0; i < 3; i++) center[i] /= m.vertices.length;
  const tris = faceTriangles(m);
  const normals = [];
  const flippedFaces = [];
  const out = cloneMesh(m);
  // Lat mat goc (faces) theo tam giac tuong ung: moi face n-gon lat toan bo.
  const triToFace = [];
  m.faces.forEach((f, fi) => { for (let i = 1; i + 1 < f.length; i++) triToFace.push(fi); });
  const faceFlip = new Set();
  tris.forEach((t, ti) => {
    const a = m.vertices[t[0]], b = m.vertices[t[1]], c = m.vertices[t[2]];
    const n = triNormal(a, b, c);
    const cen = triCentroid(a, b, c);
    const outward = sub(cen, center);
    if (len(outward) > 1e-12 && dot(n, outward) < 0) faceFlip.add(triToFace[ti]);
    normals.push(n);
  });
  faceFlip.forEach((fi) => {
    out.faces[fi] = [...m.faces[fi]].reverse();
    flippedFaces.push(fi);
  });
  // Normal sau khi lat: tinh lai.
  const normalsAfter = faceTriangles(out).map((t) => triNormal(out.vertices[t[0]], out.vertices[t[1]], out.vertices[t[2]]));
  return { mesh: out, normals: normalsAfter, flippedCount: flippedFaces.length, flippedFaces, totalFaces: m.faces.length };
}
/**
 * findBoundaryLoops(mesh) — vong bien KIN: chuoi canh chi dung 1 lan, noi
 * thanh vong kin. Chuoi treo (dangling chain do dinh trung / mat suy bien)
 * duoc tia bot truoc (dinh bac 1 loai dan) — chi vong kin moi la lo that.
 * Tra [{vertices:[...], edgeCount, lengthM}].
 */
export function findBoundaryLoops(mesh) {
  const m = normalizeMesh(mesh);
  const counts = edgeCounts(m);
  // Canh bien (dung 1 lan), bo canh tu vong (dinh lap — mat suy bien).
  const bEdges = [];
  for (const e of counts.values()) {
    if (e.count === 1 && e.a !== e.b) bEdges.push({ a: e.a, b: e.b, faces: [...e.faces] });
  }
  const adj = new Map();
  bEdges.forEach((e, i) => {
    if (!adj.has(e.a)) adj.set(e.a, []);
    if (!adj.has(e.b)) adj.set(e.b, []);
    adj.get(e.a).push({ to: e.b, edge: i });
    adj.get(e.b).push({ to: e.a, edge: i });
  });
  // Tia la: xoa dan canh noi voi dinh bac 1 cho toi khi on dinh.
  const alive = new Set(bEdges.map((_, i) => i));
  let changed = true;
  while (changed) {
    changed = false;
    const deg = new Map();
    for (const i of alive) {
      const e = bEdges[i];
      deg.set(e.a, (deg.get(e.a) || 0) + 1);
      deg.set(e.b, (deg.get(e.b) || 0) + 1);
    }
    for (const i of [...alive]) {
      const e = bEdges[i];
      if ((deg.get(e.a) || 0) === 1 || (deg.get(e.b) || 0) === 1) {
        alive.delete(i);
        changed = true;
      }
    }
  }
  // Tach vong kin tu cac canh con lai.
  const used = new Set();
  const loops = [];
  for (const startEdge of [...alive]) {
    if (used.has(startEdge)) continue;
    const e0 = bEdges[startEdge];
    const loop = [e0.a, e0.b];
    let prev = e0.a, cur = e0.b;
    used.add(startEdge);
    let closed = false;
    const guard = alive.size + 2;
    for (let step = 0; step < guard; step++) {
      if (cur === e0.a) { closed = true; break; }
      const nexts = (adj.get(cur) || []).filter((n) => alive.has(n.edge) && !used.has(n.edge) && n.to !== prev);
      if (nexts.length === 0) break;
      const back = nexts.find((n) => n.to === e0.a);
      const nxt = back || nexts[0];
      used.add(nxt.edge);
      prev = cur;
      cur = nxt.to;
      if (cur === e0.a) { closed = true; break; }
      loop.push(cur);
    }
    if (closed && loop.length >= 3) {
      let lengthM = 0;
      for (let i = 0; i < loop.length; i++) lengthM += dist(m.vertices[loop[i]], m.vertices[loop[(i + 1) % loop.length]]);
      loops.push({ vertices: loop, edgeCount: loop.length, lengthM: +lengthM.toFixed(6) });
    }
  }
  return loops;
}
/**
 * fillHoles(mesh) — lap moi lo bien bang fan tu dinh dau vong (tam giac).
 * Huong mat lap duoc chinh theo normal TB cua cac mat ke vong (huong ra
 * ngoai). Tra {mesh, holesFound, holesFilled, facesAdded, holeSizes,
 * beforeFaces, afterFaces}. Lo < 3 canh thi bo qua (khong lap duoc).
 */
export function fillHoles(mesh) {
  const m = normalizeMesh(mesh);
  const loops = findBoundaryLoops(m);
  const counts = edgeCounts(m);
  const out = cloneMesh(m);
  let filled = 0;
  const holeSizes = [];
  for (const loop of loops) {
    if (loop.vertices.length < 3) continue;
    const v = loop.vertices;
    // Normal TB cua cac mat ke vong bien (de dinh huong mat lap).
    const ref = [0, 0, 0];
    let refCount = 0;
    for (let i = 0; i < v.length; i++) {
      const e = counts.get(edgeKey(v[i], v[(i + 1) % v.length]));
      if (!e) continue;
      for (const fi of e.faces) {
        const t = faceTriangles(m)[fi];
        if (!t) continue;
        const n = triNormal(m.vertices[t[0]], m.vertices[t[1]], m.vertices[t[2]]);
        ref[0] += n[0]; ref[1] += n[1]; ref[2] += n[2];
        refCount++;
      }
    }
    const refN = refCount ? norm(ref) : null;
    for (let i = 1; i + 1 < v.length; i++) {
      let tri = [v[0], v[i], v[i + 1]];
      if (refN) {
        const n = triNormal(out.vertices[tri[0]], out.vertices[tri[1]], out.vertices[tri[2]]);
        if (dot(n, refN) < 0) tri = [tri[0], tri[2], tri[1]];
      }
      out.faces.push(tri);
      if (out.faceMaterials) out.faceMaterials.push(out.faceMaterials[0] ?? 0);
    }
    filled++;
    holeSizes.push(v.length);
  }
  return {
    mesh: out, holesFound: loops.length, holesFilled: filled,
    facesAdded: out.faces.length - m.faces.length, holeSizes,
    beforeFaces: m.faces.length, afterFaces: out.faces.length,
  };
}

// ===========================================================================
// 3. TACH / GOP MESH
// ===========================================================================
/** subMeshFromFaces(mesh, faceIndices, name) — mesh con chi gom cac mat da chon. */
function subMeshFromFaces(m, faceIndices, name) {
  const used = new Set();
  for (const fi of faceIndices) for (const idx of m.faces[fi]) used.add(idx);
  const mapping = new Array(m.vertices.length).fill(-1);
  const verts = [];
  const uvs = m.uvs ? [] : null;
  [...used].sort((a, b) => a - b).forEach((old) => {
    mapping[old] = verts.length;
    verts.push([...m.vertices[old]]);
    if (uvs) uvs.push([...m.uvs[old]]);
  });
  const faces = faceIndices.map((fi) => m.faces[fi].map((idx) => mapping[idx]));
  const materials = m.materials.length ? deepCloneJson(m.materials) : [];
  const faceMaterials = m.faceMaterials ? faceIndices.map((fi) => m.faceMaterials[fi]) : null;
  return { name, vertices: verts, faces, uvs, materials, faceMaterials, visible: true };
}
/**
 * splitMeshByMaterial(mesh) — tach thanh 1 mesh / vat lieu dang dung.
 * Tra {meshes, beforeMeshes: 1, afterMeshes, parts:[{material, faceCount,
 * vertexCount}]}. Mat khong co face nao thi khong tach.
 */
export function splitMeshByMaterial(mesh) {
  const m = normalizeMesh(mesh);
  const groups = new Map(); // matKey -> face indices
  m.faces.forEach((f, fi) => {
    const key = m.faceMaterials ? String(m.faceMaterials[fi]) : '0';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(fi);
  });
  const meshes = [];
  const parts = [];
  for (const [key, fis] of groups) {
    const matName = m.materials[Number(key)]?.name || `material_${key}`;
    const part = subMeshFromFaces(m, fis, `${m.name}_${matName}`);
    meshes.push(part);
    parts.push({ material: matName, materialIndex: Number(key), faceCount: fis.length, vertexCount: part.vertices.length });
  }
  return { meshes, beforeMeshes: 1, afterMeshes: meshes.length, parts };
}
/**
 * splitMeshByConnectedComponents(mesh) — tach theo vung lien thong (mat noi
 * nhau qua canh chung). Tra {meshes, beforeMeshes: 1, afterMeshes,
 * parts:[{faceCount, vertexCount}]}.
 */
export function splitMeshByConnectedComponents(mesh) {
  const m = normalizeMesh(mesh);
  const tris = faceTriangles(m);
  // Kieu noi: 2 tam giac noi nhau neu chung canh.
  const adj = new Map(); // triIdx -> [triIdx]
  const edgeToTris = new Map();
  tris.forEach((t, ti) => {
    for (let k = 0; k < 3; k++) {
      const key = edgeKey(t[k], t[(k + 1) % 3]);
      if (!edgeToTris.has(key)) edgeToTris.set(key, []);
      edgeToTris.get(key).push(ti);
    }
  });
  for (const list of edgeToTris.values()) {
    for (const a of list) for (const b of list) {
      if (a !== b) {
        if (!adj.has(a)) adj.set(a, new Set());
        adj.get(a).add(b);
      }
    }
  }
  const seen = new Set();
  const components = [];
  for (let i = 0; i < tris.length; i++) {
    if (seen.has(i)) continue;
    const comp = [];
    const stack = [i];
    seen.add(i);
    while (stack.length) {
      const cur = stack.pop();
      comp.push(cur);
      for (const nb of adj.get(cur) || []) {
        if (!seen.has(nb)) { seen.add(nb); stack.push(nb); }
      }
    }
    components.push(comp);
  }
  // Map tam giac ve face goc (fan: face i -> tri 1..n-2).
  const triToFace = [];
  m.faces.forEach((f, fi) => { for (let k = 1; k + 1 < f.length; k++) triToFace.push(fi); });
  const meshes = [];
  const parts = [];
  components.forEach((comp, ci) => {
    const faceSet = [...new Set(comp.map((ti) => triToFace[ti]))].sort((a, b) => a - b);
    const part = subMeshFromFaces(m, faceSet, `${m.name}_part${ci + 1}`);
    meshes.push(part);
    parts.push({ component: ci + 1, faceCount: faceSet.length, vertexCount: part.vertices.length });
  });
  return { meshes, beforeMeshes: 1, afterMeshes: meshes.length, parts };
}
/**
 * splitMeshByRegion(mesh, regionFn) — tach theo ham vung: regionFn(vertex,
 * vertexIndex) -> ten vung (string). Mat thuoc vung cua tam mat (trung binh
 * 3 dinh). Tra {meshes, afterMeshes, parts}.
 */
export function splitMeshByRegion(mesh, regionFn) {
  const m = normalizeMesh(mesh);
  if (typeof regionFn !== 'function') throw new Error('splitMeshByRegion: can regionFn(vertex, index)');
  const groups = new Map();
  m.faces.forEach((f, fi) => {
    const center = [0, 0, 0];
    for (const idx of f) { center[0] += m.vertices[idx][0]; center[1] += m.vertices[idx][1]; center[2] += m.vertices[idx][2]; }
    for (let i = 0; i < 3; i++) center[i] /= f.length;
    const key = String(regionFn(center, fi));
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(fi);
  });
  const meshes = [];
  const parts = [];
  for (const [key, fis] of groups) {
    const part = subMeshFromFaces(m, fis, `${m.name}_${key}`);
    meshes.push(part);
    parts.push({ region: key, faceCount: fis.length, vertexCount: part.vertices.length });
  }
  return { meshes, beforeMeshes: 1, afterMeshes: meshes.length, parts };
}
/**
 * splitSelectedFaces(mesh, faceIndices) — tach mat da chon thanh mesh rieng.
 * Tra {selected, remaining, selectedFaceCount, remainingFaceCount}.
 */
export function splitSelectedFaces(mesh, faceIndices) {
  const m = normalizeMesh(mesh);
  const sel = [...new Set(faceIndices)].filter((i) => Number.isInteger(i) && i >= 0 && i < m.faces.length);
  if (sel.length === 0) throw new Error('splitSelectedFaces: khong co mat hop le nao duoc chon');
  const selSet = new Set(sel);
  const rest = m.faces.map((_, i) => i).filter((i) => !selSet.has(i));
  const selected = subMeshFromFaces(m, sel.sort((a, b) => a - b), `${m.name}_selected`);
  const remaining = subMeshFromFaces(m, rest, `${m.name}_remaining`);
  return { selected, remaining, selectedFaceCount: sel.length, remainingFaceCount: rest.length };
}
/**
 * mergeMeshes(meshes) — gop nhieu mesh thanh 1 (dinh/mat noi tiep, vat lieu
 * giu nguyen theo chi so goc + doi ten neu trung). Tra {mesh, meshCount,
 * vertexCount, faceCount, sources:[{name, vertices, faces}]}.
 */
export function mergeMeshes(meshes) {
  if (!Array.isArray(meshes) || meshes.length === 0) throw new Error('mergeMeshes: can array mesh khac rong');
  const parts = meshes.map((raw) => normalizeMesh(raw));
  const vertices = [];
  const faces = [];
  const uvs = parts.every((p) => p.uvs) ? [] : null;
  const materials = [];
  const faceMaterials = [];
  const sources = [];
  const matIndexMap = []; // per part: old mat idx -> new mat idx
  for (const p of parts) {
    const offset = vertices.length;
    const map = new Map();
    p.materials.forEach((mat, mi) => {
      let name = mat.name || `material_${materials.length}`;
      if (materials.some((x) => x.name === name)) name = `${name}_${materials.length}`;
      map.set(mi, materials.length);
      materials.push({ ...deepCloneJson(mat), name });
    });
    for (const v of p.vertices) vertices.push([...v]);
    if (uvs) for (const uv of p.uvs) uvs.push([...uv]);
    p.faces.forEach((f, fi) => {
      faces.push(f.map((idx) => idx + offset));
      faceMaterials.push(p.faceMaterials ? map.get(p.faceMaterials[fi]) ?? 0 : 0);
    });
    sources.push({ name: p.name, vertices: p.vertices.length, faces: p.faces.length });
    matIndexMap.push(map);
  }
  const mesh = {
    name: parts.map((p) => p.name).join('+'),
    vertices, faces, uvs,
    materials, faceMaterials,
    visible: true,
  };
  return { mesh, meshCount: parts.length, vertexCount: vertices.length, faceCount: faces.length, sources };
}

// ===========================================================================
// 4. TOI UU MESH
// ===========================================================================
/**
 * decimateMesh(mesh, keepRatio=0.5) — giam mat: xoa mat co dien tich nho
 * nhat truoc toi khi dat ti le giu. Sai so hinh dang = khoang cach lon nhat /
 * trung binh tu dinh + tam mat GOC toi be mat SAU giam (mm).
 * Tra {mesh, beforeFaces, afterFaces, targetFaces, removedFaces, keptRatio,
 * shapeErrorMm:{max, mean}, shapeErrorSamples}.
 */
export function decimateMesh(mesh, keepRatio = 0.5) {
  const m = normalizeMesh(mesh);
  if (!(Number.isFinite(keepRatio) && keepRatio > 0 && keepRatio <= 1)) {
    throw new Error('decimateMesh: keepRatio phai trong (0, 1]');
  }
  const tris = faceTriangles(m);
  const targetFaces = Math.max(1, Math.round(tris.length * keepRatio));
  if (targetFaces >= tris.length) {
    return {
      mesh: cloneMesh(m), beforeFaces: m.faces.length, afterFaces: m.faces.length,
      targetFaces, removedFaces: 0, keptRatio: 1,
      shapeErrorMm: { max: 0, mean: 0 }, shapeErrorSamples: tris.length * 2,
    };
  }
  // Chi ho tro giam tren mesh tam giac (face n-gon: triangulate truoc).
  const triMesh = { ...cloneMesh(m), faces: tris };
  const areas = tris.map((t, i) => ({ i, area: triArea3(m.vertices[t[0]], m.vertices[t[1]], m.vertices[t[2]]) }));
  areas.sort((a, b) => a.area - b.area || a.i - b.i);
  const removeSet = new Set(areas.slice(0, tris.length - targetFaces).map((x) => x.i));
  const keptIdx = tris.map((_, i) => i).filter((i) => !removeSet.has(i));
  const keptTris = keptIdx.map((i) => tris[i]);
  let dec = { ...triMesh, faces: keptTris };
  // Giu faceMaterials dong bo khi mesh goc toan tam giac; mesh n-gon thi bo
  // (triangulate lam lech anh xa mat -> vat lieu).
  if (m.faceMaterials && m.faces.every((f) => f.length === 3)) {
    dec.faceMaterials = keptIdx.map((i) => m.faceMaterials[i]);
  } else {
    dec.faceMaterials = null;
  }
  dec = removeOrphanVertices(dec).mesh;
  // Sai so: dinh goc + tam mat goc -> be mat sau giam.
  const samples = [...m.vertices];
  for (const t of tris) samples.push(triCentroid(m.vertices[t[0]], m.vertices[t[1]], m.vertices[t[2]]));
  let maxErr = 0, sumErr = 0;
  for (const p of samples) {
    const d = pointToMeshDistance(p, dec);
    maxErr = Math.max(maxErr, d);
    sumErr += d;
  }
  return {
    mesh: dec, beforeFaces: m.faces.length, afterFaces: dec.faces.length,
    targetFaces, removedFaces: tris.length - keptTris.length,
    keptRatio: +(dec.faces.length / m.faces.length).toFixed(4),
    shapeErrorMm: { max: +(maxErr * 1000).toFixed(3), mean: +((sumErr / samples.length) * 1000).toFixed(3) },
    shapeErrorSamples: samples.length,
  };
}
/** faceNormals(mesh) — normal moi tam giac. */
export function faceNormals(mesh) {
  const m = normalizeMesh(mesh);
  return faceTriangles(m).map((t) => triNormal(m.vertices[t[0]], m.vertices[t[1]], m.vertices[t[2]]));
}
/**
 * measureNormalAngle(mesh) — goc trung binh giua 2 mat ke nhau (dihedral,
 * do) + goc lon nhat. Mat ke = chung canh.
 */
export function measureNormalAngle(mesh) {
  const m = normalizeMesh(mesh);
  const tris = faceTriangles(m);
  const normals = faceNormals(m);
  const counts = edgeCounts(m);
  const angles = [];
  for (const e of counts.values()) {
    if (e.faces.length !== 2) continue;
    const [f1, f2] = e.faces;
    const c = clamp(dot(normals[f1], normals[f2]), -1, 1);
    angles.push(Math.acos(c) * 180 / Math.PI);
  }
  if (angles.length === 0) return { meanDeg: 0, maxDeg: 0, pairCount: 0 };
  return {
    meanDeg: +(angles.reduce((a, b) => a + b, 0) / angles.length).toFixed(3),
    maxDeg: +Math.max(...angles).toFixed(3),
    pairCount: angles.length,
  };
}
/**
 * setShading(mesh, mode='smooth'|'flat') — smooth: normal dinh = trung binh
 * normal cac mat ke (chuan hoa); flat: normal dinh = normal mat (moi dinh
 * dung chung 1 mat ke se lay normal mat do — tra them faceNormals).
 * Tra {mesh, mode, normals (per-vertex), faceNormals, meanVertexFaceAngleDeg
 * (smooth: goc TB giua normal dinh va normal mat ke; flat: 0), dihedral}.
 */
export function setShading(mesh, mode = 'smooth') {
  const m = normalizeMesh(mesh);
  if (mode !== 'smooth' && mode !== 'flat') throw new Error("setShading: mode phai la 'smooth' hoac 'flat'");
  const tris = faceTriangles(m);
  const fn = faceNormals(m);
  const out = cloneMesh(m);
  out.shading = mode;
  let normals;
  let meanVertexFaceAngleDeg = 0;
  if (mode === 'flat') {
    normals = m.vertices.map(() => [0, 0, 1]);
    // Moi dinh lay normal cua mat dau tien chua no.
    const seen = new Set();
    tris.forEach((t, ti) => {
      for (const idx of t) {
        if (!seen.has(idx)) { seen.add(idx); normals[idx] = [...fn[ti]]; }
      }
    });
  } else {
    const acc = m.vertices.map(() => [0, 0, 0]);
    tris.forEach((t, ti) => {
      for (const idx of t) {
        acc[idx][0] += fn[ti][0]; acc[idx][1] += fn[ti][1]; acc[idx][2] += fn[ti][2];
      }
    });
    normals = acc.map((v) => norm(v));
    let sum = 0, count = 0;
    tris.forEach((t, ti) => {
      for (const idx of t) {
        const c = clamp(dot(normals[idx], fn[ti]), -1, 1);
        sum += Math.acos(c) * 180 / Math.PI;
        count++;
      }
    });
    meanVertexFaceAngleDeg = count ? +(sum / count).toFixed(3) : 0;
  }
  out.normals = normals;
  return {
    mesh: out, mode, normals, faceNormals: fn,
    meanVertexFaceAngleDeg, dihedral: measureNormalAngle(m),
  };
}
/**
 * optimizeUVs(mesh) — do muc do dung UV: dien tich tam giac UV / o [0,1]^2,
 * so dao (vung lien thong theo dinh UV), bbox UV.
 * Tra {uvAreaUsed, uvAreaTotal: 1, usedPercent, unusedPercent, islandCount,
 * bboxUV, hasUVs}.
 */
export function optimizeUVs(mesh) {
  const m = normalizeMesh(mesh);
  if (!m.uvs) {
    return { hasUVs: false, uvAreaUsed: 0, uvAreaTotal: 1, usedPercent: 0, unusedPercent: 100, islandCount: 0, bboxUV: null };
  }
  const tris = faceTriangles(m);
  let area = 0;
  for (const t of tris) {
    const [a, b, c] = [m.uvs[t[0]], m.uvs[t[1]], m.uvs[t[2]]];
    area += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
  }
  const islands = countUVIslands(m);
  let minU = Infinity, minV = Infinity, maxU = -Infinity, maxV = -Infinity;
  for (const [u, v] of m.uvs) {
    minU = Math.min(minU, u); maxU = Math.max(maxU, u);
    minV = Math.min(minV, v); maxV = Math.max(maxV, v);
  }
  const usedPercent = +(Math.min(1, area) * 100).toFixed(2);
  return {
    hasUVs: true,
    uvAreaUsed: +area.toFixed(6),
    uvAreaTotal: 1,
    usedPercent,
    unusedPercent: +(100 - usedPercent).toFixed(2),
    islandCount: islands,
    bboxUV: { min: [round6(minU), round6(minV)], max: [round6(maxU), round6(maxV)], size: [round6(maxU - minU), round6(maxV - minV)] },
  };
}
/** countUVIslands(mesh) — so dao UV (mat noi nhau qua dinh chung). */
export function countUVIslands(mesh) {
  const m = normalizeMesh(mesh);
  if (!m.uvs) return 0;
  const tris = faceTriangles(m);
  const adj = new Map();
  const edgeToTris = new Map();
  tris.forEach((t, ti) => {
    for (let k = 0; k < 3; k++) {
      const key = edgeKey(t[k], t[(k + 1) % 3]);
      if (!edgeToTris.has(key)) edgeToTris.set(key, []);
      edgeToTris.get(key).push(ti);
    }
  });
  for (const list of edgeToTris.values()) {
    for (const a of list) for (const b of list) {
      if (a !== b) {
        if (!adj.has(a)) adj.set(a, new Set());
        adj.get(a).add(b);
      }
    }
  }
  const seen = new Set();
  let count = 0;
  for (let i = 0; i < tris.length; i++) {
    if (seen.has(i)) continue;
    count++;
    const stack = [i];
    seen.add(i);
    while (stack.length) {
      const cur = stack.pop();
      for (const nb of adj.get(cur) || []) {
        if (!seen.has(nb)) { seen.add(nb); stack.push(nb); }
      }
    }
  }
  return count;
}
/**
 * checkManifold(mesh) — kiem manifold: canh dung dung 2 lan thi manifold.
 * Tra {manifold, watertight, boundaryEdges, nonManifoldEdges,
 * nonManifoldEdgeList:[{a, b, count, faces}], boundaryEdgeList, edgeCount}.
 */
export function checkManifold(mesh) {
  const m = normalizeMesh(mesh);
  const counts = edgeCounts(m);
  const nonManifoldEdgeList = [];
  const boundaryEdgeList = [];
  for (const e of counts.values()) {
    if (e.count > 2) nonManifoldEdgeList.push({ a: e.a, b: e.b, count: e.count, faces: [...e.faces] });
    else if (e.count === 1) boundaryEdgeList.push({ a: e.a, b: e.b, count: 1, faces: [...e.faces] });
  }
  return {
    manifold: nonManifoldEdgeList.length === 0,
    watertight: nonManifoldEdgeList.length === 0 && boundaryEdgeList.length === 0,
    boundaryEdges: boundaryEdgeList.length,
    nonManifoldEdges: nonManifoldEdgeList.length,
    nonManifoldEdgeList,
    boundaryEdgeList,
    edgeCount: counts.size,
  };
}

// ===========================================================================
// 5. DO MESH
// ===========================================================================
/**
 * measureSurfaceArea(mesh) — dien tich be mat: {surfaceAreaM2,
 * surfaceAreaCm2, triangleCount}.
 */
export function measureSurfaceArea(mesh) {
  const m = normalizeMesh(mesh);
  const tris = faceTriangles(m);
  let area = 0;
  for (const t of tris) area += triArea3(m.vertices[t[0]], m.vertices[t[1]], m.vertices[t[2]]);
  return { surfaceAreaM2: round6(area), surfaceAreaCm2: +(area * 10000).toFixed(3), triangleCount: tris.length };
}
/**
 * measureVolume(mesh) — the tich signed-tetra (triet tieu o tam goc toa do):
 * V = sum dot(a, cross(b, c)) / 6. Tra {volumeM3, volumeCm3, volumeSignedM3,
 * triangleCount}. Mesh mo thi the tich la gia tri gan dung (khong kin).
 */
export function measureVolume(mesh) {
  const m = normalizeMesh(mesh);
  const tris = faceTriangles(m);
  let vol = 0;
  for (const t of tris) {
    const a = m.vertices[t[0]], b = m.vertices[t[1]], c = m.vertices[t[2]];
    vol += dot(a, cross(b, c)) / 6;
  }
  return {
    volumeM3: +Math.abs(vol).toFixed(6),
    volumeCm3: +(Math.abs(vol) * 1e6).toFixed(3),
    volumeSignedM3: +vol.toFixed(6),
    triangleCount: tris.length,
  };
}
/**
 * estimateThickness(mesh) — do day uoc tinh = 2*V/A (tam phang) + canh nho
 * nhat bbox de doi chieu. Tra {thicknessMm, thicknessFromVolumeMm,
 * minBboxMm, volumeCm3, surfaceAreaCm2, method}.
 */
export function estimateThickness(mesh) {
  const m = normalizeMesh(mesh);
  const vol = measureVolume(m);
  const area = measureSurfaceArea(m);
  const bbox = measureBoundingBox(m);
  const minBbox = Math.min(...bbox.size);
  const t = area.surfaceAreaM2 > 1e-12 ? (2 * vol.volumeM3) / area.surfaceAreaM2 : 0;
  return {
    thicknessMm: +(t * 1000).toFixed(3),
    thicknessFromVolumeMm: +(t * 1000).toFixed(3),
    minBboxMm: +(minBbox * 1000).toFixed(3),
    volumeCm3: vol.volumeCm3,
    surfaceAreaCm2: area.surfaceAreaCm2,
    method: '2*V/A (tam phang) + canh bbox nho nhat de doi chieu',
  };
}
/**
 * checkSymmetry(mesh, opts={plane:'x', toleranceM:0.005}) — doi xung guong
 * qua mat phang qua tam bbox. Tra {plane, center, score, meanErrorMm,
 * maxErrorMm, matchedCount, totalCount, toleranceM, symmetric}.
 */
export function checkSymmetry(mesh, opts = {}) {
  const m = normalizeMesh(mesh);
  const plane = opts.plane || 'x';
  const axis = { x: 0, y: 1, z: 2 }[plane];
  if (axis === undefined) throw new Error("checkSymmetry: plane phai la 'x', 'y' hoac 'z'");
  const tolerance = Number.isFinite(opts.toleranceM) ? opts.toleranceM : 0.005;
  const bbox = measureBoundingBox(m);
  const center = bbox.center[axis];
  let matched = 0, sumDist = 0, maxDist = 0;
  for (const p of m.vertices) {
    const mirrored = [...p];
    mirrored[axis] = 2 * center - p[axis];
    let best = Infinity;
    for (const q of m.vertices) best = Math.min(best, dist(mirrored, q));
    sumDist += best;
    maxDist = Math.max(maxDist, best);
    if (best <= tolerance) matched++;
  }
  const total = m.vertices.length;
  return {
    plane, center: round6(center),
    score: +(matched / total).toFixed(4),
    meanErrorMm: +((sumDist / total) * 1000).toFixed(3),
    maxErrorMm: +(maxDist * 1000).toFixed(3),
    matchedCount: matched, totalCount: total,
    toleranceM: tolerance,
    symmetric: matched / total >= 0.95,
  };
}
/**
 * checkClosed(mesh) — mesh kin? Tra {closed, watertight, boundaryEdges,
 * nonManifoldEdges, holes (vong bien), holeCount, degenerateFaces}.
 */
export function checkClosed(mesh) {
  const m = normalizeMesh(mesh);
  const man = checkManifold(m);
  const loops = findBoundaryLoops(m);
  const tris = faceTriangles(m);
  let degenerate = 0;
  for (const t of tris) {
    if (triArea3(m.vertices[t[0]], m.vertices[t[1]], m.vertices[t[2]]) < 1e-12) degenerate++;
  }
  return {
    closed: man.boundaryEdges === 0,
    watertight: man.watertight && degenerate === 0,
    boundaryEdges: man.boundaryEdges,
    nonManifoldEdges: man.nonManifoldEdges,
    holes: loops.map((l) => ({ edgeCount: l.edgeCount, lengthM: l.lengthM })),
    holeCount: loops.length,
    degenerateFaces: degenerate,
  };
}
/**
 * hausdorffDistance(meshA, meshB) — do lech 2 mesh: dinh + tam mat cua A toi
 * be mat B va nguoc lai. Tra {maxMm, meanMm, maxAtoBMm, meanAtoBMm,
 * maxBtoAMm, meanBtoAMm, sampleCount}.
 */
export function hausdorffDistance(meshA, meshB) {
  const a = normalizeMesh(meshA);
  const b = normalizeMesh(meshB);
  const sample = (src, dst) => {
    const pts = [...src.vertices];
    for (const t of faceTriangles(src)) {
      pts.push(triCentroid(src.vertices[t[0]], src.vertices[t[1]], src.vertices[t[2]]));
    }
    const ds = pts.map((p) => pointToMeshDistance(p, dst));
    return { max: Math.max(...ds), mean: ds.reduce((x, y) => x + y, 0) / ds.length, count: ds.length };
  };
  const ab = sample(a, b);
  const ba = sample(b, a);
  return {
    maxMm: +(Math.max(ab.max, ba.max) * 1000).toFixed(3),
    meanMm: +(((ab.mean * ab.count + ba.mean * ba.count) / (ab.count + ba.count)) * 1000).toFixed(3),
    maxAtoBMm: +(ab.max * 1000).toFixed(3),
    meanAtoBMm: +(ab.mean * 1000).toFixed(3),
    maxBtoAMm: +(ba.max * 1000).toFixed(3),
    meanBtoAMm: +(ba.mean * 1000).toFixed(3),
    sampleCount: ab.count + ba.count,
  };
}

// ===========================================================================
// 6. SUA UV
// ===========================================================================
/**
 * getUVMap(mesh) — xem UV map: {hasUVs, uvs, count, bboxUV, islandCount,
 * usedPercent}. Khong co UV thi tra hasUVs:false.
 */
export function getUVMap(mesh) {
  const m = normalizeMesh(mesh);
  if (!m.uvs) return { hasUVs: false, uvs: [], count: 0, bboxUV: null, islandCount: 0, usedPercent: 0 };
  const opt = optimizeUVs(m);
  return {
    hasUVs: true,
    uvs: m.uvs.map((uv) => [...uv]),
    count: m.uvs.length,
    bboxUV: opt.bboxUV,
    islandCount: opt.islandCount,
    usedPercent: opt.usedPercent,
  };
}
/**
 * flipUV(mesh, axis='u'|'v') — lat UV: u -> 1-u hoac v -> 1-v.
 * Tra {mesh, axis}.
 */
export function flipUV(mesh, axis = 'u') {
  const m = normalizeMesh(mesh);
  if (!m.uvs) throw new Error('flipUV: mesh khong co UV');
  if (axis !== 'u' && axis !== 'v') throw new Error("flipUV: axis phai la 'u' hoac 'v'");
  const out = cloneMesh(m);
  out.uvs = m.uvs.map(([u, v]) => (axis === 'u' ? [1 - u, v] : [u, 1 - v]));
  return { mesh: out, axis };
}
/**
 * rotateUV(mesh, angleDeg, center=[0.5,0.5]) — xoay UV quanh tam (mặc dinh
 * tam o [0,1]^2). Tra {mesh, angleDeg, center}.
 */
export function rotateUV(mesh, angleDeg, center = [0.5, 0.5]) {
  const m = normalizeMesh(mesh);
  if (!m.uvs) throw new Error('rotateUV: mesh khong co UV');
  if (!Number.isFinite(angleDeg)) throw new Error('rotateUV: angleDeg phai la so');
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  const [cx, cy] = center;
  const snap = (x) => (Math.abs(x) < 1e-12 ? 0 : x);
  const out = cloneMesh(m);
  out.uvs = m.uvs.map(([u, v]) => {
    const du = u - cx, dv = v - cy;
    return [snap(cx + du * cos - dv * sin), snap(cy + du * sin + dv * cos)];
  });
  return { mesh: out, angleDeg, center: [...center] };
}
/**
 * scaleUV(mesh, su, sv, center=[0,0]) — scale UV quanh tam (mac dinh goc
 * toa do). Tra {mesh, scale:[su,sv], center}.
 */
export function scaleUV(mesh, su, sv = su, center = [0, 0]) {
  const m = normalizeMesh(mesh);
  if (!m.uvs) throw new Error('scaleUV: mesh khong co UV');
  if (!(Number.isFinite(su) && Number.isFinite(sv) && su !== 0 && sv !== 0)) {
    throw new Error('scaleUV: su/sv phai la so khac 0');
  }
  const [cx, cy] = center;
  const out = cloneMesh(m);
  out.uvs = m.uvs.map(([u, v]) => [cx + (u - cx) * su, cy + (v - cy) * sv]);
  return { mesh: out, scale: [su, sv], center: [...center] };
}
/** triOverlapArea2D — dien tich giao nhau cua 2 tam giac 2D (clip polygon). */
function triOverlapArea2D(t1, t2) {
  // Clip polygon t1 theo 3 nua mat phang cua t2 (CCW).
  let poly = t1.map((p) => [...p]);
  const orient = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const area2 = orient(t2[0], t2[1], t2[2]);
  if (Math.abs(area2) < 1e-15) return 0;
  const ccw = area2 > 0;
  for (let k = 0; k < 3; k++) {
    const a = t2[k], b = t2[(k + 1) % 3];
    const inside = (p) => (ccw ? orient(a, b, p) >= -1e-12 : orient(a, b, p) <= 1e-12);
    const intersect = (p1, p2) => {
      const d1 = orient(a, b, p1), d2 = orient(a, b, p2);
      const t = d1 / (d1 - d2);
      return [p1[0] + (p2[0] - p1[0]) * t, p1[1] + (p2[1] - p1[1]) * t];
    };
    const next = [];
    for (let i = 0; i < poly.length; i++) {
      const cur = poly[i], prev = poly[(i + poly.length - 1) % poly.length];
      const curIn = inside(cur), prevIn = inside(prev);
      if (curIn) {
        if (!prevIn) next.push(intersect(prev, cur));
        next.push(cur);
      } else if (prevIn) {
        next.push(intersect(prev, cur));
      }
    }
    poly = next;
    if (poly.length < 3) return 0;
  }
  let area2sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    area2sum += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(area2sum) / 2;
}
/**
 * checkUVOverlap(mesh) — UV chong lan: tong dien tich giao nhau cua tung cap
 * tam giac UV / tong dien tich UV. Tra {overlapPercent, overlappedArea,
 * totalArea, overlappingPairs:[{faceA, faceB, area}], pairCount}.
 */
export function checkUVOverlap(mesh) {
  const m = normalizeMesh(mesh);
  if (!m.uvs) return { overlapPercent: 0, overlappedArea: 0, totalArea: 0, overlappingPairs: [], pairCount: 0, hasUVs: false };
  const tris = faceTriangles(m);
  const uvTris = tris.map((t) => [m.uvs[t[0]], m.uvs[t[1]], m.uvs[t[2]]]);
  let total = 0;
  for (const t of uvTris) {
    total += Math.abs((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1])) / 2;
  }
  const pairs = [];
  let overlapped = 0;
  for (let i = 0; i < uvTris.length; i++) {
    for (let j = i + 1; j < uvTris.length; j++) {
      const a = triOverlapArea2D(uvTris[i], uvTris[j]);
      if (a > 1e-12) {
        overlapped += a;
        pairs.push({ faceA: i, faceB: j, area: +a.toFixed(6) });
      }
    }
  }
  return {
    hasUVs: true,
    overlapPercent: total > 1e-12 ? +(overlapped / total * 100).toFixed(2) : 0,
    overlappedArea: +overlapped.toFixed(6),
    totalArea: +total.toFixed(6),
    overlappingPairs: pairs,
    pairCount: pairs.length,
  };
}
/**
 * checkUVOutOfBounds(mesh) — UV ngoai bien [0,1]: dem UV loi.
 * Tra {outCount, outIndices, outUVs:[{index, uv}], inBoundsPercent,
 * totalCount, minU, maxU, minV, maxV}.
 */
export function checkUVOutOfBounds(mesh) {
  const m = normalizeMesh(mesh);
  if (!m.uvs) return { outCount: 0, outIndices: [], outUVs: [], inBoundsPercent: 100, totalCount: 0, minU: null, maxU: null, minV: null, maxV: null, hasUVs: false };
  const outUVs = [];
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  m.uvs.forEach(([u, v], i) => {
    minU = Math.min(minU, u); maxU = Math.max(maxU, u);
    minV = Math.min(minV, v); maxV = Math.max(maxV, v);
    if (u < 0 || u > 1 || v < 0 || v > 1) outUVs.push({ index: i, uv: [u, v] });
  });
  return {
    hasUVs: true,
    outCount: outUVs.length,
    outIndices: outUVs.map((o) => o.index),
    outUVs,
    inBoundsPercent: +(((m.uvs.length - outUVs.length) / m.uvs.length) * 100).toFixed(2),
    totalCount: m.uvs.length,
    minU: round6(minU), maxU: round6(maxU), minV: round6(minV), maxV: round6(maxV),
  };
}

// ===========================================================================
// 7. MATERIAL & TEXTURE
// ===========================================================================
/** textureBytes(tex) — dung luong uoc tinh = width*height*channels (mac dinh 4). */
export function textureBytes(tex) {
  if (!tex || !Number.isFinite(tex.width) || !Number.isFinite(tex.height)) {
    throw new Error('textureBytes: texture can width + height');
  }
  const channels = Number.isFinite(tex.channels) ? tex.channels : 4;
  return tex.width * tex.height * channels;
}
/**
 * listMaterials(mesh) — [{name, index, faceCount, textureCount, textures:
 * [{name, width, height, channels, bytes, enabled}], estimatedBytes}].
 */
export function listMaterials(mesh) {
  const m = normalizeMesh(mesh);
  return m.materials.map((mat, mi) => {
    const faceCount = m.faceMaterials ? m.faceMaterials.filter((x) => x === mi).length : (mi === 0 ? m.faces.length : 0);
    const textures = (mat.textures || []).map((t) => ({
      name: t.name || 'texture',
      width: t.width, height: t.height,
      channels: Number.isFinite(t.channels) ? t.channels : 4,
      bytes: textureBytes(t),
      enabled: t.enabled !== false,
    }));
    return {
      name: mat.name || `material_${mi}`,
      index: mi,
      faceCount,
      textureCount: textures.length,
      textures,
      estimatedBytes: textures.reduce((a, t) => a + t.bytes, 0),
    };
  });
}
/**
 * measureTextures(mesh) — {textureCount, totalBytes, totalBytesMB,
 * textures:[{material, name, width, height, bytes}], materialCount}.
 */
export function measureTextures(mesh) {
  const m = normalizeMesh(mesh);
  const list = listMaterials(m);
  const textures = [];
  for (const mat of list) {
    for (const t of mat.textures) textures.push({ material: mat.name, ...t });
  }
  const totalBytes = textures.reduce((a, t) => a + t.bytes, 0);
  return {
    textureCount: textures.length,
    totalBytes,
    totalBytesMB: +(totalBytes / (1024 * 1024)).toFixed(3),
    textures,
    materialCount: list.length,
  };
}
/**
 * assignMaterial(mesh, target, materialRef) — doi material: target = 'all'
 * hoac faceIndex (so) hoac [faceIndices]; materialRef = index (so) hoac ten.
 * Tra {mesh, before, after, target, material}.
 */
export function assignMaterial(mesh, target, materialRef) {
  const m = normalizeMesh(mesh);
  const matIdx = typeof materialRef === 'number'
    ? materialRef
    : m.materials.findIndex((x) => x.name === materialRef);
  if (matIdx < 0 || matIdx >= m.materials.length) throw new Error(`assignMaterial: khong co material ${materialRef}`);
  const out = cloneMesh(m);
  if (!out.faceMaterials) out.faceMaterials = new Array(m.faces.length).fill(0);
  const before = [...out.faceMaterials];
  const apply = (fi) => { out.faceMaterials[fi] = matIdx; };
  if (target === 'all') {
    for (let i = 0; i < m.faces.length; i++) apply(i);
  } else if (Number.isInteger(target)) {
    if (target < 0 || target >= m.faces.length) throw new Error(`assignMaterial: face ${target} vuot pham vi`);
    apply(target);
  } else if (Array.isArray(target)) {
    for (const fi of target) {
      if (!Number.isInteger(fi) || fi < 0 || fi >= m.faces.length) throw new Error(`assignMaterial: face ${fi} vuot pham vi`);
      apply(fi);
    }
  } else {
    throw new Error("assignMaterial: target phai la 'all', so face hoac [faceIndices]");
  }
  const changed = before.filter((b, i) => b !== out.faceMaterials[i]).length;
  return {
    mesh: out,
    before, after: [...out.faceMaterials],
    changedFaces: changed,
    target, material: m.materials[matIdx].name || `material_${matIdx}`,
    materialIndex: matIdx,
  };
}
/**
 * toggleTexture(mesh, materialRef, textureName, enabled) — bat/tat 1 texture
 * trong 1 material. Tra {mesh, material, texture, enabled, found}.
 */
export function toggleTexture(mesh, materialRef, textureName, enabled) {
  const m = normalizeMesh(mesh);
  const matIdx = typeof materialRef === 'number'
    ? materialRef
    : m.materials.findIndex((x) => x.name === materialRef);
  if (matIdx < 0 || matIdx >= m.materials.length) throw new Error(`toggleTexture: khong co material ${materialRef}`);
  const out = cloneMesh(m);
  const mat = out.materials[matIdx];
  mat.textures = mat.textures || [];
  const tex = mat.textures.find((t) => t.name === textureName);
  if (!tex) return { mesh: out, material: mat.name, texture: textureName, enabled: !!enabled, found: false };
  tex.enabled = !!enabled;
  return { mesh: out, material: mat.name, texture: textureName, enabled: !!enabled, found: true };
}
/** setMaterialName(mesh, materialRef, newName) — doi ten material. */
export function setMaterialName(mesh, materialRef, newName) {
  const m = normalizeMesh(mesh);
  if (typeof newName !== 'string' || newName === '') throw new Error('setMaterialName: can ten moi khac rong');
  const matIdx = typeof materialRef === 'number'
    ? materialRef
    : m.materials.findIndex((x) => x.name === materialRef);
  if (matIdx < 0 || matIdx >= m.materials.length) throw new Error(`setMaterialName: khong co material ${materialRef}`);
  if (m.materials.some((x, i) => i !== matIdx && x.name === newName)) {
    throw new Error(`setMaterialName: ten ${newName} da ton tai`);
  }
  const out = cloneMesh(m);
  const before = out.materials[matIdx].name;
  out.materials[matIdx].name = newName;
  return { mesh: out, before, after: newName, materialIndex: matIdx };
}

// ===========================================================================
// 8. DON HET 1 LAN + BAO CAO + CHAY HET
// ===========================================================================
/** CLEAN_ALL_STEPS — 5 buoc don (thu tu co dinh). */
export const CLEAN_ALL_STEPS = [
  { id: 'mergeDuplicates', name: 'Gop dinh trung' },
  { id: 'removeDegenerate', name: 'Xoa mat 0 dien tich' },
  { id: 'removeOrphans', name: 'Xoa dinh mo coi' },
  { id: 'recalculateNormals', name: 'Sua normal nguoc' },
  { id: 'fillHoles', name: 'Lap lo' },
];
/**
 * cleanAllMesh(mesh, opts={thresholdM:1e-4, onProgress}) — chay tuan tu 5
 * buoc don + tien trinh % + bang truoc/sau tung buoc.
 * onProgress({stepIndex, totalSteps, percent, stepId, stepName}).
 * Tra {mesh, steps:[{id, name, before, after, removed, percent}],
 * before:{vertices, faces}, after:{vertices, faces}, watertight, progressPercents}.
 */
export function cleanAllMesh(mesh, opts = {}) {
  const m = normalizeMesh(mesh);
  const thresholdM = Number.isFinite(opts.thresholdM) ? opts.thresholdM : 1e-4;
  const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
  const steps = [];
  const progressPercents = [];
  let cur = cloneMesh(m);
  const emit = (i, stepId, stepName) => {
    const percent = Math.round(((i + 1) / CLEAN_ALL_STEPS.length) * 100);
    progressPercents.push(percent);
    if (onProgress) onProgress({ stepIndex: i, totalSteps: CLEAN_ALL_STEPS.length, percent, stepId, stepName });
  };
  // 1. Gop dinh trung.
  {
    const r = mergeDuplicateVertices(cur, thresholdM);
    cur = r.mesh;
    steps.push({ id: 'mergeDuplicates', name: 'Gop dinh trung', before: { vertices: r.beforeVertices, faces: m.faces.length }, after: { vertices: r.afterVertices, faces: r.mesh.faces.length }, removed: r.removed, percent: 20 });
    emit(0, 'mergeDuplicates', 'Gop dinh trung');
  }
  // 2. Xoa mat 0 dien tich.
  {
    const r = removeDegenerateFaces(cur);
    cur = r.mesh;
    steps.push({ id: 'removeDegenerate', name: 'Xoa mat 0 dien tich', before: { vertices: cur.vertices.length, faces: r.beforeFaces }, after: { vertices: cur.vertices.length, faces: r.afterFaces }, removed: r.removed, percent: 40 });
    emit(1, 'removeDegenerate', 'Xoa mat 0 dien tich');
  }
  // 3. Xoa dinh mo coi.
  {
    const r = removeOrphanVertices(cur);
    cur = r.mesh;
    steps.push({ id: 'removeOrphans', name: 'Xoa dinh mo coi', before: { vertices: r.beforeVertices, faces: cur.faces.length }, after: { vertices: r.afterVertices, faces: cur.faces.length }, removed: r.removed, percent: 60 });
    emit(2, 'removeOrphans', 'Xoa dinh mo coi');
  }
  // 4. Sua normal nguoc.
  {
    const r = recalculateNormals(cur);
    cur = r.mesh;
    steps.push({ id: 'recalculateNormals', name: 'Sua normal nguoc', before: { vertices: cur.vertices.length, faces: r.totalFaces }, after: { vertices: cur.vertices.length, faces: cur.faces.length }, removed: r.flippedCount, percent: 80 });
    emit(3, 'recalculateNormals', 'Sua normal nguoc');
  }
  // 5. Lap lo.
  {
    const r = fillHoles(cur);
    cur = r.mesh;
    steps.push({ id: 'fillHoles', name: 'Lap lo', before: { vertices: cur.vertices.length, faces: r.beforeFaces }, after: { vertices: cur.vertices.length, faces: r.afterFaces }, removed: r.holesFilled, percent: 100 });
    emit(4, 'fillHoles', 'Lap lo');
  }
  const closed = checkClosed(cur);
  return {
    mesh: cur,
    steps,
    before: { vertices: m.vertices.length, faces: m.faces.length },
    after: { vertices: cur.vertices.length, faces: cur.faces.length },
    watertight: closed.watertight,
    closed: closed.closed,
    progressPercents,
  };
}
/**
 * exportMeshReport(meshOrScene, opts={format:'text'|'json'}) — bao cao mesh.
 * text: chuoi doc duoc; json: object thuan (deep copy, sua khong anh huong goc).
 */
export function exportMeshReport(meshOrScene, opts = {}) {
  const format = opts.format || 'text';
  const arr = Array.isArray(meshOrScene)
    ? meshOrScene
    : (meshOrScene && Array.isArray(meshOrScene.meshes) ? meshOrScene.meshes : [meshOrScene]);
  const entries = arr.map((raw) => {
    const detail = getMeshDetail(raw);
    const m = normalizeMesh(raw);
    const uv = m.uvs ? {
      overlap: checkUVOverlap(m),
      outOfBounds: checkUVOutOfBounds(m),
      optimize: optimizeUVs(m),
    } : null;
    return {
      ...detail,
      manifold: checkManifold(m),
      symmetryX: checkSymmetry(m, { plane: 'x' }),
      thicknessMm: estimateThickness(m).thicknessMm,
      textures: measureTextures(m),
      uv,
    };
  });
  const report = {
    kind: 'mesh-report',
    version: 1,
    generatedAt: new Date().toISOString(),
    meshCount: entries.length,
    totalVertices: entries.reduce((a, e) => a + e.vertexCount, 0),
    totalFaces: entries.reduce((a, e) => a + e.faceCount, 0),
    meshes: entries,
  };
  if (format === 'json') return deepCloneJson(report);
  if (format !== 'text') throw new Error("exportMeshReport: format phai la 'text' hoac 'json'");
  const lines = [];
  lines.push('BAO CAO MESH (RIGA 2.4 — Mesh Tools 107)');
  lines.push(`So mesh: ${report.meshCount} | Tong dinh: ${report.totalVertices} | Tong mat: ${report.totalFaces}`);
  lines.push('');
  for (const e of entries) {
    lines.push(`[MESH] ${e.name} — dinh ${e.vertexCount}, mat ${e.faceCount} (${e.triangleCount} tam giac), UV ${e.uvCount}, material ${e.materialCount} (${e.materials.join(', ') || 'khong co'})`);
    lines.push(`  BBox: ${e.bbox.size.join(' x ')} m | tam ${e.centroid.join(', ')} | duong cheo ${e.bbox.diagonalM} m`);
    lines.push(`  Dien tich: ${e.surfaceAreaCm2} cm2 | The tich: ${e.volumeCm3} cm3 | Do day uoc tinh: ${e.thicknessMm} mm`);
    lines.push(`  Kin: ${e.closed ? 'co' : 'khong'} | Watertight: ${e.watertight ? 'co' : 'khong'} | Canh bien: ${e.boundaryEdges} | Non-manifold: ${e.nonManifoldEdges} | Lo: ${e.holeCount || 0}`);
    lines.push(`  Manifold: ${e.manifold.manifold ? 'co' : 'khong'} | Doi xung X: score ${e.symmetryX.score} (sai so TB ${e.symmetryX.meanErrorMm} mm, max ${e.symmetryX.maxErrorMm} mm)`);
    lines.push(`  Texture: ${e.textures.textureCount} cai, ${e.textures.totalBytes} B (${e.textures.totalBytesMB} MB)`);
    if (e.uv) {
      lines.push(`  UV: dung ${e.uv.optimize.usedPercent}% | chong lan ${e.uv.overlap.overlapPercent}% (${e.uv.overlap.pairCount} cap) | ngoai bien ${e.uv.outOfBounds.outCount}/${e.uv.outOfBounds.totalCount}`);
    } else {
      lines.push('  UV: khong co');
    }
    lines.push('');
  }
  return lines.join('\n');
}
/**
 * runAllMeshTools(mesh, opts={}) — chay het 8 nhom tren mesh demo, tra bang
 * tong ket {groups:[{id, name, tools:[{id, name, summary}]}], summaryTable,
 * report (text), cleanAll, meshCount}. Khong throw khi 1 nhom loi — ghi
 * error vao tool do.
 */
export function runAllMeshTools(mesh, opts = {}) {
  const m = normalizeMesh(mesh);
  const groups = [];
  const run = (id, name, fn) => {
    try {
      const r = fn();
      return { id, name, ok: true, summary: r };
    } catch (e) {
      return { id, name, ok: false, summary: null, error: e.message };
    }
  };
  // Nhom 1 — Xem mesh.
  groups.push({
    id: 'view', name: 'Xem mesh',
    tools: [
      run('list', 'Liet ke mesh', () => { const l = listMeshes([m]); return `${l.length} mesh: ${l[0].name} (${l[0].vertexCount} dinh, ${l[0].faceCount} mat)`; }),
      run('detail', 'Chi tiet mesh', () => { const d = getMeshDetail(m); return `bbox ${d.bbox.size.join('x')} m, dien tich ${d.surfaceAreaCm2} cm2, the tich ${d.volumeCm3} cm3`; }),
      run('bbox', 'Bounding box', () => { const b = measureBoundingBox(m); return `size ${b.size.join(' x ')} m, duong cheo ${b.diagonalM} m`; }),
      run('visibility', 'An/hien mesh', () => { const r = toggleMeshVisible([m], m.name); return `visible: ${r.scene[0].visible}`; }),
    ],
  });
  // Nhom 2 — Don mesh.
  groups.push({
    id: 'clean', name: 'Don mesh',
    tools: [
      run('mergeDuplicates', 'Gop dinh trung', () => { const r = mergeDuplicateVertices(m); return `xoa ${r.removed} dinh (${r.beforeVertices} -> ${r.afterVertices})`; }),
      run('removeDegenerate', 'Xoa mat 0 dien tich', () => { const r = removeDegenerateFaces(m); return `xoa ${r.removed} mat (${r.beforeFaces} -> ${r.afterFaces})`; }),
      run('removeOrphans', 'Xoa dinh mo coi', () => { const r = removeOrphanVertices(m); return `xoa ${r.removed} dinh (${r.beforeVertices} -> ${r.afterVertices})`; }),
      run('recalculateNormals', 'Sua normal nguoc', () => { const r = recalculateNormals(m); return `lat ${r.flippedCount}/${r.totalFaces} mat`; }),
      run('fillHoles', 'Lap lo', () => { const r = fillHoles(m); return `lap ${r.holesFilled}/${r.holesFound} lo, +${r.facesAdded} mat`; }),
    ],
  });
  // Nhom 3 — Tach/gop mesh.
  groups.push({
    id: 'splitMerge', name: 'Tach/gop mesh',
    tools: [
      run('splitByMaterial', 'Tach theo vat lieu', () => { const r = splitMeshByMaterial(m); return `${r.beforeMeshes} -> ${r.afterMeshes} mesh`; }),
      run('splitByComponents', 'Tach theo vung lien thong', () => { const r = splitMeshByConnectedComponents(m); return `${r.beforeMeshes} -> ${r.afterMeshes} mesh`; }),
      run('splitSelected', 'Tach mat da chon', () => { const r = splitSelectedFaces(m, [0]); return `chon ${r.selectedFaceCount} mat, con lai ${r.remainingFaceCount} mat`; }),
      run('merge', 'Gop nhieu mesh', () => { const r = mergeMeshes([m, m]); return `gop 2 mesh -> ${r.vertexCount} dinh, ${r.faceCount} mat`; }),
    ],
  });
  // Nhom 4 — Toi uu mesh.
  groups.push({
    id: 'optimize', name: 'Toi uu mesh',
    tools: [
      run('decimate', 'Giam mat 50%', () => { const r = decimateMesh(m, 0.5); return `${r.beforeFaces} -> ${r.afterFaces} mat, sai so max ${r.shapeErrorMm.max} mm`; }),
      run('shadingSmooth', 'Shading muot', () => { const r = setShading(m, 'smooth'); return `goc TB dinh-mat ${r.meanVertexFaceAngleDeg} do`; }),
      run('shadingFlat', 'Shading phang', () => { const r = setShading(m, 'flat'); return `goc TB dinh-mat ${r.meanVertexFaceAngleDeg} do`; }),
      run('optimizeUV', 'Toi uu UV', () => { const r = optimizeUVs(m); return r.hasUVs ? `dung ${r.usedPercent}% UV, ${r.islandCount} dao` : 'khong co UV'; }),
      run('manifold', 'Kiem manifold', () => { const r = checkManifold(m); return r.manifold ? 'manifold' : `${r.nonManifoldEdges} canh non-manifold`; }),
    ],
  });
  // Nhom 5 — Do mesh.
  groups.push({
    id: 'measure', name: 'Do mesh',
    tools: [
      run('volume', 'The tich', () => { const r = measureVolume(m); return `${r.volumeCm3} cm3`; }),
      run('area', 'Dien tich be mat', () => { const r = measureSurfaceArea(m); return `${r.surfaceAreaCm2} cm2`; }),
      run('thickness', 'Do day uoc tinh', () => { const r = estimateThickness(m); return `${r.thicknessMm} mm`; }),
      run('symmetry', 'Doi xung X', () => { const r = checkSymmetry(m); return `score ${r.score}, sai so TB ${r.meanErrorMm} mm`; }),
      run('closed', 'Kin/khong kin', () => { const r = checkClosed(m); return r.closed ? 'kin' : `${r.holeCount} lo`; }),
      run('hausdorffSelf', 'So sanh voi chinh no', () => { const r = hausdorffDistance(m, m); return `max ${r.maxMm} mm (phai = 0)`; }),
    ],
  });
  // Nhom 6 — Sua UV.
  groups.push({
    id: 'uv', name: 'Sua UV',
    tools: [
      run('uvMap', 'Xem UV map', () => { const r = getUVMap(m); return r.hasUVs ? `${r.count} UV, bbox ${JSON.stringify(r.bboxUV.size)}` : 'khong co UV'; }),
      run('flipU', 'Lat UV theo U', () => { const r = flipUV(m, 'u'); return `lat U xong (${r.mesh.uvs.length} UV)`; }),
      run('rotateUV', 'Xoay UV 90 do', () => { const r = rotateUV(m, 90); return `xoay ${r.angleDeg} do xong`; }),
      run('scaleUV', 'Scale UV 2x', () => { const r = scaleUV(m, 2, 2); return `scale ${r.scale.join('x')} xong`; }),
      run('uvOverlap', 'UV chong lan', () => { const r = checkUVOverlap(m); return r.hasUVs ? `${r.overlapPercent}% (${r.pairCount} cap)` : 'khong co UV'; }),
      run('uvOutOfBounds', 'UV ngoai bien', () => { const r = checkUVOutOfBounds(m); return r.hasUVs ? `${r.outCount}/${r.totalCount} UV loi` : 'khong co UV'; }),
    ],
  });
  // Nhom 7 — Material & texture.
  groups.push({
    id: 'material', name: 'Material & texture',
    tools: [
      run('listMaterials', 'Liet ke material', () => { const l = listMaterials(m); return `${l.length} material: ${l.map((x) => x.name).join(', ') || 'khong co'}`; }),
      run('measureTextures', 'Do texture', () => { const r = measureTextures(m); return `${r.textureCount} texture, ${r.totalBytes} B`; }),
      run('toggleTexture', 'Bat/tat texture', () => {
        const l = listMaterials(m);
        if (!l.length || !l[0].textures.length) return 'khong co texture de bat/tat';
        const r = toggleTexture(m, 0, l[0].textures[0].name, false);
        return `texture ${r.texture}: enabled=${r.enabled}`;
      }),
    ],
  });
  // Nhom 8 — Don het 1 lan + bao cao.
  const cleanAll = cleanAllMesh(m, { onProgress: opts.onProgress });
  groups.push({
    id: 'cleanAll', name: 'Don het mesh 1 lan',
    tools: [
      run('cleanAllMesh', 'Don het 1 lan', () => `${cleanAll.before.vertices} dinh/${cleanAll.before.faces} mat -> ${cleanAll.after.vertices} dinh/${cleanAll.after.faces} mat, watertight=${cleanAll.watertight}`),
      run('exportReport', 'Xuat bao cao mesh', () => { const t = exportMeshReport(m, { format: 'text' }); return `${t.split('\n').length} dong bao cao`; }),
    ],
  });
  const summaryTable = groups.map((g) => ({
    group: g.id,
    name: g.name,
    tools: g.tools.length,
    passed: g.tools.filter((t) => t.ok).length,
    failed: g.tools.filter((t) => !t.ok).length,
  }));
  return {
    groups,
    summaryTable,
    cleanAll,
    report: exportMeshReport(m, { format: 'text' }),
    meshCount: 1,
    totalTools: groups.reduce((a, g) => a + g.tools.length, 0),
    totalPassed: groups.reduce((a, g) => a + g.tools.filter((t) => t.ok).length, 0),
  };
}

// ===========================================================================
// CAU TRUC CUA SO (de integrator noi UI — khong render o day)
// ===========================================================================
export const MESH_TOOLS_WINDOW = {
  id: 'mesh-tools',
  title: 'Mesh Tools / Cong cu Mesh',
  module: '107-mesh-tools.js',
  groups: [
    {
      id: 'view', name: '1. Xem mesh',
      tools: [
        { id: 'listMeshes', fn: 'listMeshes', label: 'Liet ke mesh trong scene', measures: ['ten', 'so dinh', 'so mat', 'so UV', 'material'] },
        { id: 'getMeshDetail', fn: 'getMeshDetail', label: 'Chi tiet mesh dang chon', measures: ['bbox', 'dien tich', 'the tich', 'kin/khong kin'] },
        { id: 'setMeshVisible', fn: 'setMeshVisible', label: 'An/hien tung mesh', measures: ['trang thai visible'] },
        { id: 'measureBoundingBox', fn: 'measureBoundingBox', label: 'Do bounding box', measures: ['min/max/size/center', 'duong cheo m'] },
      ],
    },
    {
      id: 'clean', name: '2. Don mesh',
      tools: [
        { id: 'mergeDuplicateVertices', fn: 'mergeDuplicateVertices', label: 'Xoa dinh trung (nhap nguong)', measures: ['dinh truoc/sau', 'so dinh xoa'] },
        { id: 'removeDegenerateFaces', fn: 'removeDegenerateFaces', label: 'Xoa mat 0 dien tich', measures: ['mat truoc/sau', 'so mat xoa'] },
        { id: 'removeOrphanVertices', fn: 'removeOrphanVertices', label: 'Xoa dinh mo coi', measures: ['dinh truoc/sau'] },
        { id: 'recalculateNormals', fn: 'recalculateNormals', label: 'Sua normal nguoc', measures: ['so mat lat'] },
        { id: 'fillHoles', fn: 'fillHoles', label: 'Lap lo', measures: ['so lo lap', 'so mat them'] },
      ],
    },
    {
      id: 'splitMerge', name: '3. Tach/gop mesh',
      tools: [
        { id: 'splitMeshByMaterial', fn: 'splitMeshByMaterial', label: 'Tach theo vat lieu', measures: ['so mesh truoc/sau'] },
        { id: 'splitMeshByConnectedComponents', fn: 'splitMeshByConnectedComponents', label: 'Tach theo vung lien thong', measures: ['so mesh truoc/sau'] },
        { id: 'splitMeshByRegion', fn: 'splitMeshByRegion', label: 'Tach theo vung chon (ham vung)', measures: ['so mesh truoc/sau'] },
        { id: 'splitSelectedFaces', fn: 'splitSelectedFaces', label: 'Tach mat da chon thanh mesh rieng', measures: ['mat chon / mat con lai'] },
        { id: 'mergeMeshes', fn: 'mergeMeshes', label: 'Gop nhieu mesh thanh 1', measures: ['dinh/mat sau gop'] },
      ],
    },
    {
      id: 'optimize', name: '4. Toi uu mesh',
      tools: [
        { id: 'decimateMesh', fn: 'decimateMesh', label: 'Giam mat (nhap ti le %)', measures: ['mat truoc/sau', 'sai so hinh dang mm'] },
        { id: 'setShading', fn: 'setShading', label: 'Lam muot / phang shading', measures: ['goc normal TB do'] },
        { id: 'optimizeUVs', fn: 'optimizeUVs', label: 'Toi uu UV', measures: ['dien tich UV dung/khong dung %'] },
        { id: 'checkManifold', fn: 'checkManifold', label: 'Kiem mesh manifold', measures: ['so canh non-manifold', 'danh sach canh'] },
      ],
    },
    {
      id: 'measure', name: '5. Do mesh',
      tools: [
        { id: 'measureVolume', fn: 'measureVolume', label: 'Do the tich', measures: ['cm3'] },
        { id: 'measureSurfaceArea', fn: 'measureSurfaceArea', label: 'Do dien tich be mat', measures: ['cm2'] },
        { id: 'estimateThickness', fn: 'estimateThickness', label: 'Do day uoc tinh', measures: ['mm'] },
        { id: 'checkSymmetry', fn: 'checkSymmetry', label: 'Kiem tra doi xung', measures: ['score', 'sai so mm'] },
        { id: 'checkClosed', fn: 'checkClosed', label: 'Kiem tra kin/khong kin', measures: ['so lo', 'canh bien'] },
        { id: 'hausdorffDistance', fn: 'hausdorffDistance', label: 'So sanh 2 mesh (Hausdorff)', measures: ['max/TB mm'] },
      ],
    },
    {
      id: 'uv', name: '6. Sua UV',
      tools: [
        { id: 'getUVMap', fn: 'getUVMap', label: 'Xem UV map', measures: ['danh sach UV', 'bbox UV'] },
        { id: 'flipUV', fn: 'flipUV', label: 'Lat UV (truc U/V)', measures: ['toa do UV sau lat'] },
        { id: 'rotateUV', fn: 'rotateUV', label: 'Xoay UV', measures: ['toa do UV sau xoay'] },
        { id: 'scaleUV', fn: 'scaleUV', label: 'Scale UV', measures: ['toa do UV sau scale'] },
        { id: 'checkUVOverlap', fn: 'checkUVOverlap', label: 'Kiem UV chong lan', measures: ['% dien tich chong'] },
        { id: 'checkUVOutOfBounds', fn: 'checkUVOutOfBounds', label: 'Kiem UV ngoai bien [0,1]', measures: ['so UV loi'] },
      ],
    },
    {
      id: 'material', name: '7. Material & texture',
      tools: [
        { id: 'listMaterials', fn: 'listMaterials', label: 'Liet ke material tung mesh', measures: ['so mat/material', 'so texture'] },
        { id: 'assignMaterial', fn: 'assignMaterial', label: 'Doi material', measures: ['mat doi', 'material moi'] },
        { id: 'toggleTexture', fn: 'toggleTexture', label: 'Bat/tat texture', measures: ['trang thai enabled'] },
        { id: 'measureTextures', fn: 'measureTextures', label: 'Do dung luong texture', measures: ['so texture', 'bytes/MB'] },
      ],
    },
    {
      id: 'cleanAll', name: '8. Don het mesh 1 lan',
      tools: [
        { id: 'cleanAllMesh', fn: 'cleanAllMesh', label: 'Don het mesh 1 lan', measures: ['tien trinh %', 'bang truoc/sau tung buoc'] },
        { id: 'exportMeshReport', fn: 'exportMeshReport', label: 'Xuat bao cao mesh (text/JSON)', measures: ['so mesh', 'tong dinh/mat'] },
        { id: 'runAllMeshTools', fn: 'runAllMeshTools', label: 'Chay het cac nhom', measures: ['bang tong ket 8 nhom'] },
      ],
    },
  ],
};
