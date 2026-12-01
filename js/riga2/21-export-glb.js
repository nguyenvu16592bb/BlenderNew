// 21-export-glb.js — RIGA 2.0 (nhóm D)
// Đổi clip thuần <-> THREE.AnimationClip và xuất GLB nhị phân bằng GLTFExporter.
// KHÔNG import tĩnh 'three' ở đây: THREE và GLTFExporter được nhận qua tham
// số (theo CONTRACT 21), để module test được trong node với stub THREE mà
// không cần tải three từ mạng. Chuyển Euler <-> quaternion dùng công thức
// XYZ chuẩn của three.js (R = Rx * Ry * Rz, Euler độ, thứ tự XYZ).
// Làm gì: plainClipToThreeClip, threeClipToPlain, exportGlb, validateExportedGlb.
// Giới hạn thật (v1):
// - KHÔNG nhúng texture / morph target / multi-material — exporter chỉ ghi
//   mesh + skeleton + skin + animation như GLTFExporter mặc định.
// - threeClipToPlain ước lượng fps từ bước thời gian nhỏ nhất (fps: 30 khi
//   times không đều); clip gốc nên giữ lại bản thuần nếu cần fps chính xác.
// - exportGlb tin GLTFExporter của caller; nếu exporter trả về JSON thay vì
//   ArrayBuffer (binary: false) thì hàm throw thay vì giả vờ thành công.

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

// Euler độ (XYZ) -> quaternion [x,y,z,w], đúng công thức THREE 'XYZ':
// q = qx * qy * qz.
export function eulerDegToQuat([rx = 0, ry = 0, rz = 0] = []) {
  const x = rx * DEG2RAD * 0.5;
  const y = ry * DEG2RAD * 0.5;
  const z = rz * DEG2RAD * 0.5;
  const c1 = Math.cos(x);
  const s1 = Math.sin(x);
  const c2 = Math.cos(y);
  const s2 = Math.sin(y);
  const c3 = Math.cos(z);
  const s3 = Math.sin(z);
  return [
    s1 * c2 * c3 + c1 * s2 * s3,
    c1 * s2 * c3 - s1 * c2 * s3,
    c1 * c2 * s3 + s1 * s2 * c3,
    c1 * c2 * c3 - s1 * s2 * s3,
  ];
}

// Quaternion [x,y,z,w] -> Euler độ (XYZ), nghịch đảo của eulerDegToQuat
// (trích từ ma trận xoay R = Rx * Ry * Rz; có xử lý gimbal lock |sy| ~ 1).
export function quatToEulerDeg([x = 0, y = 0, z = 0, w = 1] = []) {
  const r00 = 1 - 2 * (y * y + z * z);
  const r01 = 2 * (x * y - z * w);
  const r02 = 2 * (x * z + y * w);
  const r10 = 2 * (x * y + z * w);
  const r11 = 1 - 2 * (x * x + z * z);
  const r12 = 2 * (y * z - x * w);
  const r22 = 1 - 2 * (x * x + y * y);
  const sy = Math.max(-1, Math.min(1, r02));
  let rx;
  let ry;
  let rz;
  if (Math.abs(sy) < 0.999999) {
    ry = Math.asin(sy);
    rx = Math.atan2(-r12, r22);
    rz = Math.atan2(-r01, r00);
  } else {
    // Gimbal lock: đặt rx = 0, lấy rz từ hàng giữa.
    ry = sy > 0 ? Math.PI / 2 : -Math.PI / 2;
    rx = 0;
    rz = Math.atan2(r10, r11);
  }
  return [rx * RAD2DEG, ry * RAD2DEG, rz * RAD2DEG];
}

function trackBoneName(trackName) {
  const m = /^\.?([^.]+)\./.exec(String(trackName ?? ''));
  return m ? m[1] : null;
}

// plainClipToThreeClip(THREE, clip) => THREE.AnimationClip.
// rotationsDeg -> QuaternionKeyframeTrack `bone.quaternion` (Euler XYZ);
// positions (nếu có) -> VectorKeyframeTrack `bone.position`. times giữ nguyên.
// QUAN TRỌNG (RIGA 2.2, bug gốc từ 2.0): tên track KHÔNG có dấu '.' đầu —
// three r187 PropertyBinding.parseTrackName('.hips.quaternion') cho nodeName
// '.hips' (dấu '.' dính vào tên) nên mixer + GLTFExporter không tìm được
// xương nào: clip procedural phát mà rig đứng yên + export GLB 0 channels.
// Tên đúng là `hips.quaternion` (không dấu đầu) thì findNode khớp.
export function plainClipToThreeClip(THREE, clip) {
  if (!THREE?.AnimationClip || !THREE?.QuaternionKeyframeTrack || !THREE?.VectorKeyframeTrack) {
    throw new Error('plainClipToThreeClip: THREE thiếu AnimationClip/KeyframeTrack.');
  }
  if (!clip || typeof clip !== 'object') throw new Error('plainClipToThreeClip: clip thiếu.');
  const tracks = [];
  let duration = clip.duration ?? 0;
  for (const [bone, track] of Object.entries(clip.tracks ?? {})) {
    const times = [...(track.times ?? [])];
    if (!times.length) continue;
    duration = Math.max(duration, times[times.length - 1]);
    if (Array.isArray(track.rotationsDeg) && track.rotationsDeg.length) {
      const values = [];
      for (const e of track.rotationsDeg) values.push(...eulerDegToQuat(e));
      tracks.push(new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times, values));
    }
    if (Array.isArray(track.positions) && track.positions.length) {
      const values = [];
      for (const p of track.positions) values.push(...p);
      tracks.push(new THREE.VectorKeyframeTrack(`${bone}.position`, times, values));
    }
  }
  return new THREE.AnimationClip(clip.name ?? 'Clip', duration, tracks);
}

// threeClipToPlain(clip) => clip thuần {name, duration, fps, procedural, tracks}.
// Quaternion track -> rotationsDeg (Euler XYZ, độ); position track -> positions.
export function threeClipToPlain(clip) {
  if (!clip || !Array.isArray(clip.tracks)) throw new Error('threeClipToPlain: clip thiếu tracks.');
  const tracks = {};
  let minDt = Infinity;
  for (const track of clip.tracks) {
    const bone = trackBoneName(track.name);
    if (!bone) continue;
    const times = Array.from(track.times ?? []);
    for (let i = 1; i < times.length; i++) minDt = Math.min(minDt, times[i] - times[i - 1]);
    const entry = (tracks[bone] ??= { times });
    if (entry.times.length !== times.length) entry.times = times;
    const values = Array.from(track.values ?? []);
    if (/\.quaternion$/.test(String(track.name))) {
      entry.rotationsDeg = [];
      for (let i = 0; i * 4 + 3 < values.length; i++) {
        entry.rotationsDeg.push(quatToEulerDeg(values.slice(i * 4, i * 4 + 4)));
      }
    } else if (/\.position$/.test(String(track.name))) {
      entry.positions = [];
      for (let i = 0; i * 3 + 2 < values.length; i++) {
        entry.positions.push(values.slice(i * 3, i * 3 + 3));
      }
    }
  }
  const fps = Number.isFinite(minDt) && minDt > 0 ? Math.round(1 / minDt) : 30;
  return {
    name: clip.name ?? 'Clip',
    duration: clip.duration ?? 0,
    fps,
    procedural: true,
    tracks,
  };
}

// exportGlb(THREE, GLTFExporter, root, clips, opts) => Promise<ArrayBuffer>.
// GLTFExporter: class (sẽ new) hoặc instance có parseAsync. Gọi đúng như
// riga1 exportGLB: parseAsync(root, {binary: true, trs: true, animations}).
export async function exportGlb(THREE, GLTFExporter, root, clips, opts = {}) {
  if (!root) throw new Error('exportGlb: root (THREE.Group) thiếu.');
  const exporter = (typeof GLTFExporter === 'function') ? new GLTFExporter() : GLTFExporter;
  if (!exporter || typeof exporter.parseAsync !== 'function') {
    throw new Error('exportGlb: GLTFExporter không có parseAsync.');
  }
  const validClips = (clips ?? []).filter((c) => c && Array.isArray(c.tracks) && c.tracks.length);
  const buffer = await exporter.parseAsync(root, {
    binary: true,
    trs: true,
    animations: validClips,
    ...(opts ?? {}),
  });
  if (!(buffer instanceof ArrayBuffer)) {
    throw new Error('exportGlb: exporter không trả ArrayBuffer (kiểm tra binary: true).');
  }
  return buffer;
}

// validateExportedGlb(buffer) => {ok, magic, version, length,
//   jsonChunkLength, errors[]}.
// Kiểm header GLB: magic 'glTF', version 2, length khớp buffer, chunk JSON hợp lệ.
export function validateExportedGlb(buffer) {
  const errors = [];
  const out = { ok: false, magic: null, version: null, length: null, jsonChunkLength: null, errors };
  let bytes;
  if (buffer instanceof ArrayBuffer) bytes = new Uint8Array(buffer);
  else if (ArrayBuffer.isView(buffer)) bytes = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  else { errors.push('not an ArrayBuffer/typed array'); return out; }
  if (bytes.length < 20) { errors.push(`too short: ${bytes.length} bytes`); return out; }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  out.magic = magic;
  if (magic !== 'glTF') errors.push(`bad magic: ${JSON.stringify(magic)}`);
  out.version = view.getUint32(4, true);
  if (out.version !== 2) errors.push(`bad version: ${out.version}`);
  out.length = view.getUint32(8, true);
  if (out.length !== bytes.length) errors.push(`length mismatch: header ${out.length} vs actual ${bytes.length}`);
  out.jsonChunkLength = view.getUint32(12, true);
  const chunkType = String.fromCharCode(bytes[16], bytes[17], bytes[18], bytes[19]);
  if (chunkType !== 'JSON') errors.push(`bad first chunk type: ${JSON.stringify(chunkType)}`);
  if (20 + out.jsonChunkLength > bytes.length) errors.push('JSON chunk overruns buffer');
  out.ok = errors.length === 0;
  return out;
}
