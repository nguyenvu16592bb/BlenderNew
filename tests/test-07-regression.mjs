// tests/test-07-regression.mjs — RIGA 2.2 nhóm C (sửa gốc module 07)
// Hồi quy quy ước trái/phải: _L LUÔN ở −X, _R LUÔN ở +X (khớp profile 03–06).
// Bug gốc: module 07 khi thiếu part box suy _L ở +X (sign = L ? 1 : -1),
// ngược profile (shoulder_L.pos.x < 0 ở human/monster/chibi...). Nay mọi
// suy luận phía đều qua sideSign() duy nhất trong 07-measure-landmarks.js.
// Chạy: node tests/test-07-regression.mjs — exit 1 khi có FAIL.
import assert from 'node:assert/strict';

import { PROFILE as HUMAN } from '../js/riga2/03-profiles-human.js';
import { PROFILE as QUAD } from '../js/riga2/04-profiles-quadruped.js';
import { PROFILE as MONSTER } from '../js/riga2/05-profiles-monster.js';
import {
  CHIBI_PROFILE, REPTILE_PROFILE, SPIDER_PROFILE,
} from '../js/riga2/06-profiles-nonhuman.js';
import {
  measureLandmarks, suggestBonePositions, sideSign, SIDE_SIGN,
} from '../js/riga2/07-measure-landmarks.js';

let pass = 0, fail = 0;
const failures = [];
function check(name, fn) {
  try { fn(); pass += 1; console.log(`PASS ${name}`); }
  catch (e) { fail += 1; failures.push(name); console.log(`FAIL ${name} — ${e.message}`); }
}

// Bounds không có part, tâm x = 0, cao theo profile.
function bareBounds(heightM, halfW = 0.4, halfD = 0.25) {
  return { min: [-halfW, 0, -halfD], max: [halfW, heightM, halfD] };
}

// --- 1. sideSign: nguồn duy nhất, L = −1, R = +1 ---------------------------
check('07 sideSign: L = -1, R = +1, SIDE_SIGN đóng băng', () => {
  assert.equal(sideSign('L'), -1);
  assert.equal(sideSign('R'), 1);
  assert.deepEqual({ ...SIDE_SIGN }, { L: -1, R: 1 });
  assert.ok(Object.isFrozen(SIDE_SIGN), 'SIDE_SIGN phải frozen');
});
check('07 sideSign: side lạ throw (không đoán mò)', () => {
  assert.throws(() => sideSign('X'), /side phai la/);
  assert.throws(() => sideSign(''), /side phai la/);
  assert.throws(() => sideSign(null), /side phai la/);
});

// --- 2. Không part box: đủ phía L/R, _L ở −X trên mọi cỡ -------------------
const CASES = [
  ['human', HUMAN, 1.8, 0.4],
  ['quadruped', QUAD, 0.9, 0.4],
  ['monster', MONSTER, 2.4, 0.7],
  ['chibi', CHIBI_PROFILE, 1.0, 0.25],
  ['reptile', REPTILE_PROFILE, 0.45, 0.3],
  ['spider', SPIDER_PROFILE, 0.45, 0.35],
];
for (const [label, , h, hw] of CASES) {
  check(`07 no-parts ${label}: shoulder_L x < 0 < shoulder_R x`, () => {
    const m = measureLandmarks(bareBounds(h, hw));
    assert.ok(m.landmarks.shoulder_L.pos[0] < 0, `shoulder_L.x=${m.landmarks.shoulder_L.pos[0]}`);
    assert.ok(m.landmarks.shoulder_R.pos[0] > 0, `shoulder_R.x=${m.landmarks.shoulder_R.pos[0]}`);
  });
  check(`07 no-parts ${label}: elbow/wrist/hip/knee/ankle _L ở −X, _R ở +X`, () => {
    const m = measureLandmarks(bareBounds(h, hw));
    for (const b of ['elbow', 'wrist', 'hand', 'hip', 'knee', 'ankle', 'foot', 'toe']) {
      assert.ok(m.landmarks[`${b}_L`].pos[0] < 0, `${b}_L.x=${m.landmarks[`${b}_L`].pos[0]}`);
      assert.ok(m.landmarks[`${b}_R`].pos[0] > 0, `${b}_R.x=${m.landmarks[`${b}_R`].pos[0]}`);
    }
  });
  check(`07 no-parts ${label}: đối xứng L/R qua tâm (|x_L| = |x_R|)`, () => {
    const m = measureLandmarks(bareBounds(h, hw));
    for (const b of ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle']) {
      const l = m.landmarks[`${b}_L`].pos[0];
      const r = m.landmarks[`${b}_R`].pos[0];
      assert.ok(Math.abs(l + r) < 1e-9, `${b}: L=${l} R=${r} (lệch ${Math.abs(l + r)})`);
    }
  });
}

// --- 3. Có part box: đo thật vẫn đúng phía -----------------------------------
check('07 with-parts: arm_L ở −X đo shoulder_L ở −X (measured)', () => {
  const m = measureLandmarks({
    min: [-0.4, 0, -0.2], max: [0.4, 1.8, 0.2],
    parts: {
      arm_L: { min: [-0.55, 1.2, -0.1], max: [-0.3, 1.5, 0.1] },
      arm_R: { min: [0.3, 1.2, -0.1], max: [0.55, 1.5, 0.1] },
      leg_L: { min: [-0.2, 0, -0.1], max: [0, 0.95, 0.25] },
      leg_R: { min: [0, 0, -0.1], max: [0.2, 0.95, 0.25] },
    },
  });
  assert.ok(m.landmarks.shoulder_L.pos[0] < 0);
  assert.ok(m.landmarks.shoulder_R.pos[0] > 0);
  assert.ok(m.landmarks.hip_L.pos[0] < 0);
  assert.ok(m.landmarks.hip_R.pos[0] > 0);
  assert.equal(m.landmarks.shoulder_L.source, 'measured:arm_L');
});
check('07 with-parts: part đặt sai phía thì cảnh báo rõ, không âm thầm đổi tên', () => {
  const m = measureLandmarks({
    min: [-0.4, 0, -0.2], max: [0.4, 1.8, 0.2],
    parts: { arm_L: { min: [0.3, 1.2, -0.1], max: [0.55, 1.5, 0.1] } },
  });
  assert.ok(m.warnings.some((w) => w.includes("part 'arm_L'") && w.includes('-X')),
    `warnings=${JSON.stringify(m.warnings)}`);
  // Vị trí đo thật giữ nguyên (không đổi tên lén) — cảnh báo là đủ.
  assert.ok(m.landmarks.shoulder_L.pos[0] > 0);
});

// --- 4. suggestBonePositions: shoulder_L cuối x < 0, khớp dấu profile -------
for (const [label, profile, h, hw] of CASES) {
  check(`07 suggest ${label}: mọi xương side L có x <= 0, side R có x >= 0`, () => {
    const m = measureLandmarks(bareBounds(h, hw));
    const out = suggestBonePositions(profile, m);
    for (const b of profile.bones) {
      if (b.side === 'L') {
        assert.ok(out[b.name][0] <= 0, `${b.name}.x=${out[b.name][0]} (profile ${b.pos[0]})`);
      } else if (b.side === 'R') {
        assert.ok(out[b.name][0] >= 0, `${b.name}.x=${out[b.name][0]} (profile ${b.pos[0]})`);
      }
    }
  });
  check(`07 suggest ${label}: shoulder_L cuối x < 0`, () => {
    const m = measureLandmarks(bareBounds(h, hw));
    const out = suggestBonePositions(profile, m);
    if (profile.bones.some((b) => b.name === 'shoulder_L')) {
      assert.ok(out.shoulder_L[0] < 0, `shoulder_L.x=${out.shoulder_L[0]}`);
    } else {
      // Quadruped/reptile/spider không có shoulder_L — không ép có.
      assert.equal(out.shoulder_L, undefined);
    }
  });
}
check('07 suggest human: shoulder_L khớp dấu + tỉ lệ profile (scale 1.8/1.8)', () => {
  const m = measureLandmarks(bareBounds(1.8, 0.4));
  const out = suggestBonePositions(HUMAN, m);
  assert.ok(out.shoulder_L[0] < 0 && out.shoulder_R[0] > 0);
  assert.ok(Math.abs(out.shoulder_L[0] - HUMAN.bones.find((b) => b.name === 'shoulder_L').pos[0]) < 0.25,
    `shoulder_L.x=${out.shoulder_L[0]} (profile -0.23)`);
});

console.log('');
console.log(`TEST 07-REGRESSION: ${pass} passed, ${fail} failed`);
if (failures.length) console.log(`FAILURES: ${failures.join(' | ')}`);
process.exit(fail ? 1 : 0);
