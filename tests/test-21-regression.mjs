// tests/test-21-regression.mjs — RIGA 2.2 (hồi quy module 21)
// BUG GỐC (từ 2.0): plainClipToThreeClip đặt tên track `.bone.quaternion`
// (dấu '.' đầu). Three r187 PropertyBinding.parseTrackName('.hips.quaternion')
// cho nodeName '.hips' — dấu '.' dính vào tên — nên mixer + GLTFExporter
// không tìm được xương nào: clip procedural phát mà rig đứng yên, export GLB
// 0 channels. Tên đúng là `bone.quaternion` (không dấu đầu).
// Chạy: node tests/test-21-regression.mjs — Node, không browser, không three thật.
import { plainClipToThreeClip, threeClipToPlain } from '../js/riga2/21-export-glb.js';

let pass = 0; let fail = 0;
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (cond) pass++; else fail++;
}

// Stub THREE tối thiểu (chỉ ghi lại tên/times/values của track).
class KeyframeTrack {
  constructor(name, times, values) { this.name = name; this.times = times; this.values = values; }
}
class QuaternionKeyframeTrack extends KeyframeTrack {}
class VectorKeyframeTrack extends KeyframeTrack {}
class AnimationClip {
  constructor(name, duration, tracks) { this.name = name; this.duration = duration; this.tracks = tracks; }
}
const THREE = { AnimationClip, QuaternionKeyframeTrack, VectorKeyframeTrack };

const clip = {
  name: 'Walk_test', duration: 1, fps: 30, procedural: true,
  tracks: {
    hips: { times: [0, 0.5, 1], rotationsDeg: [[0, 0, 0], [10, 0, 0], [0, 0, 0]], positions: [[0, 1, 0], [0, 1.05, 0], [0, 1, 0]] },
    spine: { times: [0, 0.5, 1], rotationsDeg: [[0, 0, 0], [0, 5, 0], [0, 0, 0]] },
  },
};

const three = plainClipToThreeClip(THREE, clip);
const names = three.tracks.map((t) => t.name);
check('21 HỒI QUY tên track không dấu . đầu', names.includes('hips.quaternion') && names.includes('hips.position') && names.includes('spine.quaternion'),
  `tracks=${JSON.stringify(names)}`);
check('21 HỒI QUY không track nào bắt đầu bằng .', names.every((n) => !n.startsWith('.')),
  `tracks=${JSON.stringify(names)}`);
check('21 HỒI QUY đủ 3 track (2 xoay + 1 vị trí)', three.tracks.length === 3,
  `count=${three.tracks.length}`);
check('21 HỒI QUY duration giữ nguyên', three.duration === 1 && three.name === 'Walk_test',
  `duration=${three.duration}`);

// Round-trip: threeClipToPlain phải đọc lại đúng tên xương + góc.
const back = threeClipToPlain(three);
const approx = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
check('21 round-trip giữ tên xương', Object.keys(back.tracks).sort().join(',') === 'hips,spine',
  `bones=${Object.keys(back.tracks).join(',')}`);
check('21 round-trip giữ góc xoay (frame giữa hips 10°)',
  approx(back.tracks.hips.rotationsDeg[1][0], 10, 0.01) && approx(back.tracks.spine.rotationsDeg[1][1], 5, 0.01),
  `hips mid=${JSON.stringify(back.tracks.hips.rotationsDeg[1])}`);
check('21 round-trip giữ positions hips (frame giữa y=1.05)',
  approx(back.tracks.hips.positions[1][1], 1.05, 1e-6),
  `hips pos mid=${JSON.stringify(back.tracks.hips.positions[1])}`);

console.log(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
