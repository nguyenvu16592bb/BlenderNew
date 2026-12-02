// 74-render-preview.js — RIGA 2.4 (nhóm G: 1924 Rendered Preview)
// Render preview OFFLINE bằng CPU path tracer tiến bộ (Monte Carlo) —
// KHÔNG phải chụp lại viewport WebGL realtime. ES module thuần: không DOM
// ở top-level, không import three, không fetch, không localStorage.
// Không side-effect khi import; chạy được cả ở node (test đo được) và
// trình duyệt (gọi từ panel, render từng đợt để không chặn UI).
//
// Cái render được: mesh thật (triangles từ Float32Array positions + index,
// vd trích từ THREE.BufferGeometry) hoặc cảnh dựng từ khớp (spheres tại vị
// trí khớp + mặt đất). Vật liệu Lambertian + emissive, đèn point/directional
// (shadow ray thật — vùng khuất sáng tối hơn đo được), nền background,
// bounce gián tiếp (cosine-weighted hemisphere, maxBounces), progressive:
// renderSamples(n) cộng dồn n sample/pixel, ảnh hội tụ dần (noise giảm).
// BVH (median split theo trục dài nhất của centroid) để trace mesh nhiều
// triangle vẫn nhanh; ray-triangle Möller–Trumbore, ray-sphere giải tích.
//
// Giới hạn thật (đọc trước khi dùng):
// - CPU thuần JS, không GPU: độ phân giải preview nhỏ (vd 320×180) + ít
//   sample (4–32 spp) mới chạy trong vài giây; không thay được Cycles/Eevee.
// - Chỉ Lambertian + emissive (không có specular/glossy, không texture,
//   không SSS, không DOF/motion blur). Tone mapping: ACES xấp xỉ + gamma.
// - Không đọc được THREE scene trực tiếp — caller trích positions/index
//   (sceneFromMesh) hoặc dựng cảnh từ khớp (sceneFromJoints).
// - toDataURL() cần canvas -> chỉ ở trình duyệt; ở node dùng toPPM() (P6)
//   hoặc getPixels() (Uint8ClampedArray RGB).

export const SOURCE_74 = 'riga2.4-render-preview';

function hasBrowser() {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}
function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

// RNG xác định (mulberry32) — seed theo (sample, x, y) để render lặp lại
// được và progressive cộng dồn đúng.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashSeed(sample, x, y) {
  let h = (sample * 374761393 + x * 668265263 + y * 2147483647) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

const v3 = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};

// ---------------------------------------------------------------------------
// Cảnh: triangles + spheres + lights
// triangle: {a:[x,y,z], b, c, color:[r,g,b] 0..1, emissive?:[r,g,b]}
// sphere: {center, radius, color, emissive?}
// light point: {type:'point', position, color, intensity}
// light dir: {type:'dir', direction (hướng TỚI nguồn sáng, đã chuẩn hoá), color, intensity}
// ---------------------------------------------------------------------------
export function sceneFromMesh({ positions, index = null, color = [0.8, 0.8, 0.8], colors = null } = {}) {
  if (!positions || positions.length < 9 || positions.length % 3 !== 0) {
    throw new Error('sceneFromMesh: cần positions Float32Array/array, độ dài chia hết cho 3, >= 9.');
  }
  const pos = positions;
  const tris = [];
  const triColor = (i) => (colors ? colors[i] : color);
  if (index && index.length >= 3) {
    for (let i = 0; i + 2 < index.length; i += 3) {
      const ia = index[i] * 3, ib = index[i + 1] * 3, ic = index[i + 2] * 3;
      tris.push({ a: [pos[ia], pos[ia + 1], pos[ia + 2]], b: [pos[ib], pos[ib + 1], pos[ib + 2]],
        c: [pos[ic], pos[ic + 1], pos[ic + 2]], color: triColor(i / 3) });
    }
  } else {
    for (let i = 0; i + 8 < pos.length; i += 9) {
      tris.push({ a: [pos[i], pos[i + 1], pos[i + 2]], b: [pos[i + 3], pos[i + 4], pos[i + 5]],
        c: [pos[i + 6], pos[i + 7], pos[i + 8]], color: triColor(i / 9) });
    }
  }
  return { triangles: tris, spheres: [], lights: [], background: [0.05, 0.06, 0.08] };
}

// Mặt đất: 2 triangle, tâm (0, y, 0), kích thước size.
export function groundPlane({ size = 10, y = 0, color = [0.45, 0.45, 0.5] } = {}) {
  const s = size / 2;
  return [
    { a: [-s, y, -s], b: [s, y, -s], c: [s, y, s], color },
    { a: [-s, y, -s], b: [s, y, s], c: [-s, y, s], color },
  ];
}

// Khối hộp (12 triangle) — dùng cho test + làm proxy vật thể.
export function boxTriangles({ center = [0, 0.5, 0], size = [1, 1, 1], color = [0.8, 0.3, 0.25] } = {}) {
  const [cx, cy, cz] = center;
  const [sx, sy, sz] = [size[0] / 2, size[1] / 2, size[2] / 2];
  const v = [
    [cx - sx, cy - sy, cz - sz], [cx + sx, cy - sy, cz - sz],
    [cx + sx, cy + sy, cz - sz], [cx - sx, cy + sy, cz - sz],
    [cx - sx, cy - sy, cz + sz], [cx + sx, cy - sy, cz + sz],
    [cx + sx, cy + sy, cz + sz], [cx - sx, cy + sy, cz + sz],
  ];
  const quads = [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]];
  return quads.flatMap(([a, b, c, d]) => [
    { a: v[a], b: v[b], c: v[c], color }, { a: v[a], b: v[c], c: v[d], color },
  ]);
}

// UV sphere -> triangles (dùng cho test + preview khớp dạng sphere).
export function uvSphereTriangles({ center = [0, 0.5, 0], radius = 0.5, widthSeg = 16, heightSeg = 12, color = [0.3, 0.6, 0.9] } = {}) {
  const tris = [];
  const pt = (i, j) => {
    const theta = (i / widthSeg) * Math.PI * 2;
    const phi = (j / heightSeg) * Math.PI;
    return [center[0] + radius * Math.sin(phi) * Math.cos(theta),
      center[1] + radius * Math.cos(phi),
      center[2] + radius * Math.sin(phi) * Math.sin(theta)];
  };
  for (let j = 0; j < heightSeg; j++) {
    for (let i = 0; i < widthSeg; i++) {
      const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1);
      if (j === 0) tris.push({ a, b, c, color });
      else if (j === heightSeg - 1) tris.push({ a, b, c, color });
      else tris.push({ a, b, c, color }, { a, b: c, c: d, color });
    }
  }
  return tris;
}

// Cảnh preview từ vị trí khớp: 1 sphere/khớp + mặt đất + đèn.
export function sceneFromJoints(joints, { radius = 0.05, color = [0.85, 0.6, 0.3], groundY = 0, groundSize = 6 } = {}) {
  const spheres = Object.entries(joints ?? {})
    .filter(([, p]) => Array.isArray(p) && p.length === 3 && p.every(isNum))
    .map(([, p]) => ({ center: [...p], radius, color }));
  return { triangles: groundPlane({ size: groundSize, y: groundY, color: [0.4, 0.4, 0.45] }),
    spheres,
    lights: [{ type: 'point', position: [2.5, 4, 2.5], color: [1, 1, 1], intensity: 18 }],
    background: [0.05, 0.06, 0.08] };
}

export function defaultLights() {
  return [
    { type: 'point', position: [2.5, 4, 2.5], color: [1, 1, 1], intensity: 18 },
    { type: 'dir', direction: v3.norm([0.4, 1, 0.3]), color: [0.9, 0.95, 1], intensity: 0.35 },
  ];
}

// ---------------------------------------------------------------------------
// BVH — median split theo trục dài nhất của centroid, leaf <= 8 triangle
// ---------------------------------------------------------------------------
function triBounds(t) {
  const xs = [t.a[0], t.b[0], t.c[0]], ys = [t.a[1], t.b[1], t.c[1]], zs = [t.a[2], t.b[2], t.c[2]];
  return { min: [Math.min(...xs), Math.min(...ys), Math.min(...zs)],
    max: [Math.max(...xs), Math.max(...ys), Math.max(...zs)] };
}
function triCentroid(t) {
  return [(t.a[0] + t.b[0] + t.c[0]) / 3, (t.a[1] + t.b[1] + t.c[1]) / 3, (t.a[2] + t.b[2] + t.c[2]) / 3];
}
export function buildBvh(triangles, { leafSize = 8 } = {}) {
  const idx = triangles.map((_, i) => i);
  const nodes = [];
  function build(list) {
    let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (const i of list) {
      const b = triBounds(triangles[i]);
      for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], b.min[k]); mx[k] = Math.max(mx[k], b.max[k]); }
    }
    const node = { min: mn, max: mx, left: -1, right: -1, tris: null };
    const id = nodes.length;
    nodes.push(node);
    if (list.length <= leafSize) { node.tris = list; return id; }
    const ext = [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]];
    const axis = ext.indexOf(Math.max(...ext));
    const sorted = [...list].sort((a, b) => triCentroid(triangles[a])[axis] - triCentroid(triangles[b])[axis]);
    const mid = Math.floor(sorted.length / 2);
    node.left = build(sorted.slice(0, mid));
    node.right = build(sorted.slice(mid));
    return id;
  }
  const root = list0(idx);
  function list0(l) { return build(l); }
  return { nodes, root, triangleCount: triangles.length, nodeCount: nodes.length };
}
function rayAabb(o, d, mn, mx) {
  let tmin = 0, tmax = Infinity;
  for (let k = 0; k < 3; k++) {
    const inv = 1 / (d[k] || 1e-12);
    let t0 = (mn[k] - o[k]) * inv, t1 = (mx[k] - o[k]) * inv;
    if (inv < 0) [t0, t1] = [t1, t0];
    tmin = Math.max(tmin, t0); tmax = Math.min(tmax, t1);
    if (tmax < tmin) return false;
  }
  return true;
}
function rayTriangle(o, d, t) {
  const e1 = v3.sub(t.b, t.a), e2 = v3.sub(t.c, t.a);
  const p = v3.cross(d, e2);
  const det = v3.dot(e1, p);
  if (Math.abs(det) < 1e-12) return null;
  const inv = 1 / det;
  const s = v3.sub(o, t.a);
  const u = v3.dot(s, p) * inv;
  if (u < 0 || u > 1) return null;
  const q = v3.cross(s, e1);
  const v = v3.dot(d, q) * inv;
  if (v < 0 || u + v > 1) return null;
  const dist = v3.dot(e2, q) * inv;
  if (dist <= 1e-6) return null;
  const n = v3.norm(v3.cross(e1, e2));
  return { dist, normal: v3.dot(n, d) > 0 ? v3.scale(n, -1) : n, tri: t };
}
function raySphere(o, d, s) {
  const oc = v3.sub(o, s.center);
  const b = v3.dot(oc, d);
  const c = v3.dot(oc, oc) - s.radius * s.radius;
  const disc = b * b - c;
  if (disc < 0) return null;
  const dist = -b - Math.sqrt(disc);
  if (dist <= 1e-6) return null;
  const hit = v3.add(o, v3.scale(d, dist));
  return { dist, normal: v3.norm(v3.sub(hit, s.center)), sphere: s };
}
function intersectScene(o, d, bvh, triangles, spheres) {
  let best = null;
  // BVH cho triangles.
  const stack = [bvh.root];
  while (stack.length) {
    const node = bvh.nodes[stack.pop()];
    if (!rayAabb(o, d, node.min, node.max)) continue;
    if (node.tris) {
      for (const i of node.tris) {
        const hit = rayTriangle(o, d, triangles[i]);
        if (hit && (!best || hit.dist < best.dist)) best = { ...hit, object: hit.tri };
      }
    } else {
      if (node.left >= 0) stack.push(node.left);
      if (node.right >= 0) stack.push(node.right);
    }
  }
  for (const s of spheres) {
    const hit = raySphere(o, d, s);
    if (hit && (!best || hit.dist < best.dist)) best = { ...hit, object: hit.sphere };
  }
  return best;
}
function occluded(o, d, maxDist, bvh, triangles, spheres) {
  const hit = intersectScene(o, d, bvh, triangles, spheres);
  return !!hit && hit.dist < maxDist;
}

// ---------------------------------------------------------------------------
// Camera + path tracer tiến bộ
// ---------------------------------------------------------------------------
export function createCamera({ position = [0, 1.2, 4], lookAt = [0, 0.8, 0], up = [0, 1, 0], fovDeg = 45, aspect = 16 / 9 } = {}) {
  const forward = v3.norm(v3.sub(lookAt, position));
  const right = v3.norm(v3.cross(forward, up));
  const trueUp = v3.cross(right, forward);
  const tanHalf = Math.tan((fovDeg * Math.PI / 180) / 2);
  return { position, forward, right, trueUp, tanHalf, aspect };
}
function cameraRay(camera, u, v, rng) {
  // u,v in [-1,1] (đã jitter); origin = camera.position.
  const dir = v3.norm(v3.add(v3.add(
    v3.scale(camera.right, u * camera.tanHalf * camera.aspect),
    v3.scale(camera.trueUp, v * camera.tanHalf)), camera.forward));
  return dir;
}
function cosineHemisphere(normal, rng) {
  // Hướng ngẫu nhiên theo cosine-weighted hemisphere quanh normal.
  const u1 = rng(), u2 = rng();
  const r = Math.sqrt(u1), phi = 2 * Math.PI * u2;
  const x = r * Math.cos(phi), y = r * Math.sin(phi), z = Math.sqrt(Math.max(0, 1 - u1));
  const w = normal;
  const a = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const t = v3.norm(v3.cross(a, w));
  const b = v3.cross(w, t);
  return v3.norm(v3.add(v3.add(v3.scale(t, x), v3.scale(b, y)), v3.scale(w, z)));
}
function traceRadiance(origin, dir, scene, bvh, maxBounces, rng) {
  let radiance = [0, 0, 0];
  let throughput = [1, 1, 1];
  let o = origin, d = dir;
  for (let bounce = 0; bounce <= maxBounces; bounce++) {
    const hit = intersectScene(o, d, bvh, scene.triangles, scene.spheres ?? []);
    if (!hit) {
      const bg = scene.background ?? [0.05, 0.06, 0.08];
      radiance = radiance.map((v, k) => v + throughput[k] * bg[k]);
      break;
    }
    const obj = hit.object;
    const albedo = obj.color ?? [0.8, 0.8, 0.8];
    const emissive = obj.emissive ?? [0, 0, 0];
    radiance = radiance.map((v, k) => v + throughput[k] * emissive[k]);
    if (bounce === maxBounces) break;
    const hitP = v3.add(o, v3.scale(d, hit.dist));
    const n = hit.normal;
    // Đèn trực tiếp (next-event estimation) + shadow ray.
    let direct = [0, 0, 0];
    for (const light of scene.lights ?? []) {
      let toLight, dist, atten = 1;
      if (light.type === 'point') {
        toLight = v3.sub(light.position, hitP);
        dist = v3.len(toLight);
        toLight = v3.scale(toLight, 1 / dist);
        atten = (light.intensity ?? 10) / (dist * dist);
      } else if (light.type === 'dir') {
        toLight = v3.norm(light.direction ?? [0.4, 1, 0.3]);
        dist = Infinity;
        atten = light.intensity ?? 0.5;
      } else continue;
      const ndotl = Math.max(0, v3.dot(n, toLight));
      if (ndotl <= 0) continue;
      const shadowOrigin = v3.add(hitP, v3.scale(n, 1e-4));
      if (occluded(shadowOrigin, toLight, dist - 1e-3, bvh, scene.triangles, scene.spheres ?? [])) continue;
      const lc = light.color ?? [1, 1, 1];
      direct = direct.map((v, k) => v + albedo[k] * lc[k] * ndotl * atten);
    }
    radiance = radiance.map((v, k) => v + throughput[k] * direct[k]);
    // Bounce gián tiếp: cosine hemisphere, throughput *= albedo (BRDF Lambert/pi
    // đã gộp vào phân phối cosine nên không chia thêm pi ở đây).
    throughput = throughput.map((v, k) => v * albedo[k]);
    if (Math.max(...throughput) < 1e-4) break;
    o = v3.add(hitP, v3.scale(n, 1e-4));
    d = cosineHemisphere(n, rng);
  }
  return radiance;
}
// ACES xấp xỉ (Narkowicz) + gamma 2.2 -> 0..255.
export function toneMapACES(rgb) {
  const aces = (x) => {
    const a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0, 1);
  };
  return rgb.map((v) => Math.round(clamp(Math.pow(aces(Math.max(0, v)), 1 / 2.2), 0, 1) * 255));
}

export function createPathTracer(scene, camera, { width = 160, height = 90, maxBounces = 2, seed = 12345 } = {}) {
  if (!Number.isInteger(width) || width < 8 || !Number.isInteger(height) || height < 8) {
    throw new Error('createPathTracer: width/height phải là số nguyên >= 8.');
  }
  const bvh = buildBvh(scene.triangles ?? []);
  const acc = new Float32Array(width * height * 3);
  let samples = 0;
  let totalMs = 0;
  const renderSamples = (n = 1) => {
    const t0 = Date.now();
    for (let s = 0; s < n; s++) {
      const sampleIdx = samples + s;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const rng = mulberry32(hashSeed(sampleIdx, x, y) ^ (seed >>> 0));
          const u = ((x + rng()) / width) * 2 - 1;
          const v = 1 - ((y + rng()) / height) * 2;
          const dir = cameraRay(camera, u, v, rng);
          const rad = traceRadiance(camera.position, dir, scene, bvh, maxBounces, rng);
          const idx = (y * width + x) * 3;
          acc[idx] += rad[0]; acc[idx + 1] += rad[1]; acc[idx + 2] += rad[2];
        }
      }
    }
    samples += n;
    totalMs += Date.now() - t0;
    return { samples, addedSamples: n, elapsedMs: totalMs, lastBatchMs: Date.now() - t0 };
  };
  const getPixels = () => {
    const out = new Uint8ClampedArray(width * height * 3);
    for (let i = 0; i < width * height; i++) {
      const avg = [acc[i * 3] / samples, acc[i * 3 + 1] / samples, acc[i * 3 + 2] / samples];
      const mapped = toneMapACES(avg);
      out[i * 3] = mapped[0]; out[i * 3 + 1] = mapped[1]; out[i * 3 + 2] = mapped[2];
    }
    return out;
  };
  const stats = () => {
    if (samples === 0) return { samples: 0, width, height, meanLuminance: null };
    const px = getPixels();
    let sum = 0;
    const distinct = new Set();
    for (let i = 0; i < width * height; i++) {
      const r = px[i * 3], g = px[i * 3 + 1], b = px[i * 3 + 2];
      sum += 0.2126 * r + 0.7152 * g + 0.0722 * b;
      distinct.add((r >> 3) + ',' + (g >> 3) + ',' + (b >> 3));
    }
    return { samples, width, height, triangleCount: scene.triangles?.length ?? 0,
      sphereCount: scene.spheres?.length ?? 0, bvhNodes: bvh.nodeCount,
      meanLuminance: +(sum / (width * height)).toFixed(2),
      distinctColors: distinct.size, elapsedMs: totalMs,
      msPerSample: +(totalMs / samples).toFixed(1) };
  };
  const toPPM = () => {
    if (samples === 0) throw new Error('toPPM: chưa render sample nào.');
    const px = getPixels();
    const header = Buffer.from(`P6\n${width} ${height}\n255\n`, 'ascii');
    return Buffer.concat([header, Buffer.from(px)]);
  };
  const toDataURL = () => {
    if (!hasBrowser()) return { available: false, reason: 'toDataURL cần canvas ở trình duyệt — trong node dùng toPPM()/getPixels().' };
    if (samples === 0) return { available: false, reason: 'Chưa render sample nào.' };
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(width, height);
    const px = getPixels();
    for (let i = 0; i < width * height; i++) {
      img.data[i * 4] = px[i * 3]; img.data[i * 4 + 1] = px[i * 3 + 1];
      img.data[i * 4 + 2] = px[i * 3 + 2]; img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return { available: true, dataURL: canvas.toDataURL('image/png'), width, height, samples };
  };
  return { width, height, samples: () => samples, renderSamples, getPixels, stats, toPPM, toDataURL,
    bvhNodeCount: bvh.nodeCount, triangleCount: scene.triangles?.length ?? 0 };
}

// Đo ảnh: đếm pixel khác nền, độ sáng trung bình theo vùng (để chứng minh bóng đổ).
export function measureImage(pixels, width, height, { background = null } = {}) {
  let nonBg = 0;
  let sum = 0;
  const distinct = new Set();
  for (let i = 0; i < width * height; i++) {
    const r = pixels[i * 3], g = pixels[i * 3 + 1], b = pixels[i * 3 + 2];
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    sum += lum;
    distinct.add((r >> 3) + ',' + (g >> 3) + ',' + (b >> 3));
    if (!background || Math.abs(r - background[0]) + Math.abs(g - background[1]) + Math.abs(b - background[2]) > 24) nonBg += 1;
  }
  return { pixels: width * height, meanLuminance: +(sum / (width * height)).toFixed(2),
    distinctColors: distinct.size, nonBackgroundPixels: nonBg };
}
// Độ sáng trung bình của 1 vùng chữ nhật (x0,y0,w,h) — so sánh vùng bóng vs vùng sáng.
export function regionLuminance(pixels, width, height, { x0 = 0, y0 = 0, w = 1, h = 1 } = {}) {
  let sum = 0, n = 0;
  for (let y = y0; y < Math.min(height, y0 + h); y++) {
    for (let x = x0; x < Math.min(width, x0 + w); x++) {
      const i = (y * width + x) * 3;
      sum += 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2];
      n += 1;
    }
  }
  return n ? +(sum / n).toFixed(2) : null;
}

export function renderPreviewStatus() {
  return { source: SOURCE_74, engine: 'CPU path tracer (Monte Carlo, progressive, BVH)',
    browser: hasBrowser(), outputs: ['getPixels (node+browser)', 'toPPM (node)', 'toDataURL (browser)'],
    limits: 'Lambertian + emissive, không specular/texture; CPU nên preview nhỏ (<=320x180) + ít spp',
    notRealtime: 'Render offline tiến bộ — khác viewport WebGL realtime của Rigapro.html' };
}
