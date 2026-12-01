/**
 * RIGA 2.0 — 02-math-pose.js
 * Trách nhiệm: toán thuần trên mảng số cho rig/animation: vec3, Euler (độ,
 * thứ tự XYZ) <-> quaternion, slerp, clamp, nội suy góc qua wrap 360°,
 * clone/lerp pose map {boneName: {rotDeg:[rx,ry,rz], pos:[x,y,z]}}.
 * Giới hạn thật:
 * - Không DOM, không three, không side-effect. Mọi hàm pure, không mutate input.
 * - Mọi input số phải hữu hạn, đúng độ dài; sai thì throw Error rõ ràng.
 * - Euler XYZ theo quy ước three.js (intrinsic XYZ); quatToEulerDeg mất
 *   chính xác gần gimbal lock (|ry| ≈ 90°) — đó là giới hạn của Euler, không
 *   phải bug; dùng quaternion trực tiếp khi cần tránh lock.
 */

function assertFiniteNumber(v, name) {
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    throw new Error(`${name} phải là số hữu hạn, nhận được: ${String(v)}`);
  }
  return v;
}

function assertVec3(v, name) {
  if (!Array.isArray(v) || v.length !== 3) {
    throw new Error(`${name} phải là mảng [x, y, z], nhận được: ${JSON.stringify(v)}`);
  }
  v.forEach((c, i) => assertFiniteNumber(c, `${name}[${i}]`));
  return v;
}

function assertQuat(q, name) {
  if (!Array.isArray(q) || q.length !== 4) {
    throw new Error(`${name} phải là mảng [x, y, z, w], nhận được: ${JSON.stringify(q)}`);
  }
  q.forEach((c, i) => assertFiniteNumber(c, `${name}[${i}]`));
  return q;
}

function assertEulerDeg(e, name) {
  if (!Array.isArray(e) || e.length !== 3) {
    throw new Error(`${name} phải là mảng [rx, ry, rz] (độ), nhận được: ${JSON.stringify(e)}`);
  }
  e.forEach((c, i) => assertFiniteNumber(c, `${name}[${i}]`));
  return e;
}

export function degToRad(deg) {
  assertFiniteNumber(deg, 'deg');
  return (deg * Math.PI) / 180;
}

export function radToDeg(rad) {
  assertFiniteNumber(rad, 'rad');
  return (rad * 180) / Math.PI;
}

export function clamp(v, min, max) {
  assertFiniteNumber(v, 'clamp v');
  assertFiniteNumber(min, 'clamp min');
  assertFiniteNumber(max, 'clamp max');
  if (min > max) throw new Error(`clamp: min (${min}) > max (${max})`);
  return Math.min(max, Math.max(min, v));
}

export function lerp(a, b, t) {
  assertFiniteNumber(a, 'lerp a');
  assertFiniteNumber(b, 'lerp b');
  assertFiniteNumber(t, 'lerp t');
  return a + (b - a) * t;
}

export function vec3Add(a, b) {
  assertVec3(a, 'vec3Add a'); assertVec3(b, 'vec3Add b');
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function vec3Sub(a, b) {
  assertVec3(a, 'vec3Sub a'); assertVec3(b, 'vec3Sub b');
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function vec3Scale(a, s) {
  assertVec3(a, 'vec3Scale a'); assertFiniteNumber(s, 'vec3Scale s');
  return [a[0] * s, a[1] * s, a[2] * s];
}

export function vec3Dot(a, b) {
  assertVec3(a, 'vec3Dot a'); assertVec3(b, 'vec3Dot b');
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function vec3Cross(a, b) {
  assertVec3(a, 'vec3Cross a'); assertVec3(b, 'vec3Cross b');
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function vec3Length(a) {
  assertVec3(a, 'vec3Length a');
  return Math.hypot(a[0], a[1], a[2]);
}

export function vec3Normalize(a) {
  assertVec3(a, 'vec3Normalize a');
  const len = Math.hypot(a[0], a[1], a[2]);
  if (len === 0) throw new Error('vec3Normalize: không chuẩn hoá được vector 0');
  return [a[0] / len, a[1] / len, a[2] / len];
}

export function vec3Lerp(a, b, t) {
  assertVec3(a, 'vec3Lerp a'); assertVec3(b, 'vec3Lerp b');
  assertFiniteNumber(t, 'vec3Lerp t');
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

/**
 * Euler độ [rx, ry, rz], thứ tự XYZ -> quaternion [x, y, z, w].
 * Công thức khớp three.js Quaternion.setFromEuler('XYZ').
 */
export function eulerDegToQuat(eulerDeg) {
  assertEulerDeg(eulerDeg, 'eulerDegToQuat');
  const hx = degToRad(eulerDeg[0]) / 2;
  const hy = degToRad(eulerDeg[1]) / 2;
  const hz = degToRad(eulerDeg[2]) / 2;
  const cx = Math.cos(hx), sx = Math.sin(hx);
  const cy = Math.cos(hy), sy = Math.sin(hy);
  const cz = Math.cos(hz), sz = Math.sin(hz);
  return [
    sx * cy * cz + cx * sy * sz,
    cx * sy * cz - sx * cy * sz,
    cx * cy * sz + sx * sy * cz,
    cx * cy * cz - sx * sy * sz,
  ];
}

/** Quaternion [x, y, z, w] -> Euler độ [rx, ry, rz], thứ tự XYZ. */
export function quatToEulerDeg(q) {
  assertQuat(q, 'quatToEulerDeg');
  const [x, y, z, w] = q;
  const len = Math.hypot(x, y, z, w);
  if (len === 0) throw new Error('quatToEulerDeg: quaternion 0 không hợp lệ');
  const nx = x / len, ny = y / len, nz = z / len, nw = w / len;
  // Ma trận quay từ quat (chuẩn):
  // m11=1-2(y²+z²), m12=2(xy-zw), m13=2(xz+yw)
  // m21=2(xy+zw), m22=1-2(x²+z²), m23=2(yz-xw)
  // m31=2(xz-yw), m32=2(yz+xw), m33=1-2(x²+y²)
  // Với R = Rx·Ry·Rz: m13=sin(ry), m23=-sin(rx)cos(ry), m33=cos(rx)cos(ry),
  // m12=-cos(ry)sin(rz), m11=cos(ry)cos(rz) => công thức dưới đây.
  const sinrCosp = 2 * (nw * nx - ny * nz); // = -m23
  const cosrCosp = 1 - 2 * (nx * nx + ny * ny); // = m33
  const rx = Math.atan2(sinrCosp, cosrCosp);
  const sinp = 2 * (nw * ny + nz * nx); // = m13 = sin(ry)
  // Gimbal lock: |sinp| >= 1 -> ry = ±90°, rx/rz không xác định duy nhất.
  const ry = Math.abs(sinp) >= 1
    ? Math.sign(sinp) * Math.PI / 2
    : Math.asin(sinp);
  const sinyCosp = 2 * (nw * nz - nx * ny); // = -m12
  const cosyCosp = 1 - 2 * (ny * ny + nz * nz); // = m11
  const rz = Math.atan2(sinyCosp, cosyCosp);
  return [radToDeg(rx), radToDeg(ry), radToDeg(rz)];
}

/** Nhân quaternion: q = a * b (áp b trước, rồi a), trả [x, y, z, w]. */
export function quatMultiply(a, b) {
  assertQuat(a, 'quatMultiply a'); assertQuat(b, 'quatMultiply b');
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

export function quatNormalize(q) {
  assertQuat(q, 'quatNormalize');
  const len = Math.hypot(q[0], q[1], q[2], q[3]);
  if (len === 0) throw new Error('quatNormalize: quaternion 0 không hợp lệ');
  return [q[0] / len, q[1] / len, q[2] / len, q[3] / len];
}

/** Slerp giữa 2 quaternion (t trong [0, 1], không clamp — caller tự clamp nếu cần). */
export function quatSlerp(a, b, t) {
  assertQuat(a, 'quatSlerp a'); assertQuat(b, 'quatSlerp b');
  assertFiniteNumber(t, 'quatSlerp t');
  let [bx, by, bz, bw] = b;
  let dot = a[0] * bx + a[1] * by + a[2] * bz + a[3] * bw;
  // Đường ngắn nhất: lật dấu b khi dot < 0.
  if (dot < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; dot = -dot; }
  if (dot > 0.9995) {
    // Gần trùng nhau: lerp tuyến tính + chuẩn hoá.
    const out = [
      a[0] + (bx - a[0]) * t,
      a[1] + (by - a[1]) * t,
      a[2] + (bz - a[2]) * t,
      a[3] + (bw - a[3]) * t,
    ];
    return quatNormalize(out);
  }
  const theta0 = Math.acos(clamp(dot, -1, 1));
  const sinTheta0 = Math.sin(theta0);
  const theta = theta0 * t;
  const sinTheta = Math.sin(theta);
  const cosTheta = Math.cos(theta);
  const s0 = cosTheta - dot * sinTheta / sinTheta0;
  const s1 = sinTheta / sinTheta0;
  return [
    a[0] * s0 + bx * s1,
    a[1] * s0 + by * s1,
    a[2] * s0 + bz * s1,
    a[3] * s0 + bw * s1,
  ];
}

/**
 * Nội suy góc (độ) qua wrap 360°: lerpAngleDeg(350, 10, 0.5) = 0.
 * Kết quả chuẩn hoá về [0, 360).
 */
export function lerpAngleDeg(a, b, t) {
  assertFiniteNumber(a, 'lerpAngleDeg a');
  assertFiniteNumber(b, 'lerpAngleDeg b');
  assertFiniteNumber(t, 'lerpAngleDeg t');
  const delta = ((b - a + 540) % 360) - 180; // delta ngắn nhất trong [-180, 180)
  const v = a + delta * t;
  return ((v % 360) + 360) % 360;
}

function assertPoseEntry(entry, boneName) {
  if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
    throw new Error(`pose[${boneName}] phải là object {rotDeg, pos}`);
  }
  if (entry.rotDeg !== undefined) assertEulerDeg(entry.rotDeg, `pose[${boneName}].rotDeg`);
  if (entry.pos !== undefined) assertVec3(entry.pos, `pose[${boneName}].pos`);
}

function assertPose(pose, name) {
  if (pose === null || typeof pose !== 'object' || Array.isArray(pose)) {
    throw new Error(`${name} phải là pose map {boneName: {rotDeg, pos}}`);
  }
  for (const [bone, entry] of Object.entries(pose)) assertPoseEntry(entry, bone);
}

/** Deep clone pose map (không mutate input). */
export function clonePose(pose) {
  assertPose(pose, 'clonePose');
  const out = {};
  for (const [bone, entry] of Object.entries(pose)) {
    out[bone] = {
      ...(entry.rotDeg !== undefined ? { rotDeg: [...entry.rotDeg] } : {}),
      ...(entry.pos !== undefined ? { pos: [...entry.pos] } : {}),
    };
  }
  return out;
}

/**
 * Nội suy 2 pose theo t (0..1): rotDeg nội suy từng trục qua lerpAngleDeg,
 * pos nội suy tuyến tính. Xương chỉ có ở 1 pose thì giữ nguyên giá trị đó.
 * Không mutate input.
 */
export function lerpPose(a, b, t) {
  assertPose(a, 'lerpPose a');
  assertPose(b, 'lerpPose b');
  assertFiniteNumber(t, 'lerpPose t');
  const out = {};
  const names = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const name of names) {
    const ea = a[name];
    const eb = b[name];
    if (ea === undefined) { out[name] = { ...clonePose({ [name]: eb })[name] }; continue; }
    if (eb === undefined) { out[name] = { ...clonePose({ [name]: ea })[name] }; continue; }
    const entry = {};
    if (ea.rotDeg !== undefined && eb.rotDeg !== undefined) {
      entry.rotDeg = [
        lerpAngleDeg(ea.rotDeg[0], eb.rotDeg[0], t),
        lerpAngleDeg(ea.rotDeg[1], eb.rotDeg[1], t),
        lerpAngleDeg(ea.rotDeg[2], eb.rotDeg[2], t),
      ];
    } else if (ea.rotDeg !== undefined) {
      entry.rotDeg = [...ea.rotDeg];
    } else if (eb.rotDeg !== undefined) {
      entry.rotDeg = [...eb.rotDeg];
    }
    if (ea.pos !== undefined && eb.pos !== undefined) {
      entry.pos = vec3Lerp(ea.pos, eb.pos, t);
    } else if (ea.pos !== undefined) {
      entry.pos = [...ea.pos];
    } else if (eb.pos !== undefined) {
      entry.pos = [...eb.pos];
    }
    out[name] = entry;
  }
  return out;
}
