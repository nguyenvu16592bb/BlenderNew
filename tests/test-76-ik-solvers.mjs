// tests/test-76-ik-solvers.mjs — RIGA 2.4 IK/FK MO RONG (module 76)
// Node-only, khong browser, khong three. Chay: node tests/test-76-ik-solvers.mjs
// Exit 1 khi co FAIL. Do that: sai so end-effector (mm), goc khop (do),
// so vong lap, co flip — khong chi "ton tai".
import assert from 'node:assert/strict';

import {
  solveCcdLimited, solveFabrikTwistLimited, solveJacobianDls,
  solveThreeBone, solveFullBodyIk, solveFingerChain3,
  solveSplineIk2Target, solveLookAtChainIk, solveBalanceRootIk,
  SOLVER_IDS_76,
} from '../js/riga2/76-ik-solvers.js';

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

// --- Fixtures ------------------------------------------------------------------
// Tay rest (khop HUMAN 03): vai [-0.23,1.41,0] -> khuyu [-0.53,1.41,0]
// -> co tay [-0.81,1.41,0] -> ban tay [-0.99,1.41,0].
const ARM = [[-0.23, 1.41, 0], [-0.53, 1.41, 0], [-0.81, 1.41, 0], [-0.99, 1.41, 0]];
const ARM_L = [0.30, 0.28, 0.18];
const ARM_TARGET = [-0.5, 1.1, 0.3];
const ARM_POLE = [-0.6, 1.1, -0.4];

check('76 registry: 9 solver id', () => {
  assert.deepEqual(SOLVER_IDS_76, [
    'ccd-limited', 'fabrik-twist-limited', 'jacobian-dls', 'three-bone',
    'full-body', 'finger-chain-3', 'spline-2target', 'lookat-chain', 'balance-root',
  ]);
});

// --- 1. CCD co gioi han ---------------------------------------------------------
check('76 CCD: target trong tam, err 0.2mm, 9 vong, goc trong gioi han', () => {
  const r = solveCcdLimited(ARM, ARM_TARGET, ARM_L);
  assert.equal(r.converged, true);
  assert.equal(r.reachable, true);
  assert.ok(r.errorMm < 1, `err ${r.errorMm}mm`);
  assert.equal(r.iterations, 9);
  assert.equal(r.jointAnglesDeg.length, 2);
  for (const a of r.jointAnglesDeg) assert.ok(a > 0 && a < 180, `goc ${a}`);
  assert.ok(r.maxBendDeg < 170, `maxBend ${r.maxBendDeg}`);
  console.log(`  (CCD: err ${r.errorMm}mm, ${r.iterations} vong, goc trong ${r.jointAnglesDeg.join('/')}, maxBend ${r.maxBendDeg} do)`);
});

check('76 CCD: target ngoai tam, converged=false, reachable=false, err > 1000mm', () => {
  const r = solveCcdLimited(ARM, [5, 5, 5], ARM_L);
  assert.equal(r.converged, false);
  assert.equal(r.reachable, false);
  assert.ok(r.errorMm > 1000, `err ${r.errorMm}mm`);
  assert.equal(r.iterations, 50);
});

check('76 CCD: cap gap 60 do, maxBend <= 60.5, limitedJoints > 0, bao khong toi duoc that', () => {
  const r = solveCcdLimited(ARM, [-0.3, 1.0, 0.1], ARM_L, {
    limits: [{ minBendDeg: 0, maxBendDeg: 60 }, { minBendDeg: 0, maxBendDeg: 60 }],
  });
  assert.ok(r.maxBendDeg <= 60.5, `maxBend ${r.maxBendDeg}`);
  assert.ok(r.limitedJoints > 0, `limited ${r.limitedJoints}`);
  assert.equal(r.converged, false); // cap that su ngan dich toi duoc
  assert.ok(r.errorMm > 50, `err ${r.errorMm}mm`);
  console.log(`  (CCD cap 60 do: maxBend ${r.maxBendDeg} do, limited ${r.limitedJoints} lan, err ${r.errorMm}mm)`);
});

check('76 CCD: input sai thi throw', () => {
  assert.throws(() => solveCcdLimited(ARM, ARM_TARGET, [0.3, 0.28]), /lengths\.length/);
  assert.throws(() => solveCcdLimited(ARM, ARM_TARGET, ARM_L, { iterations: 0 }), /iterations/);
});

// --- 2. FABRIK + twist ---------------------------------------------------------
check('76 FABRIK-twist: pole gan huong gap, err < 1mm, |twist| <= 45.5 do', () => {
  const r = solveFabrikTwistLimited(ARM, ARM_TARGET, ARM_L, { polePos: ARM_POLE, maxTwistDeg: 45 });
  assert.equal(r.converged, true);
  assert.ok(r.errorMm < 1, `err ${r.errorMm}mm`);
  assert.ok(Math.abs(r.twistDeg) <= 45.5, `twist ${r.twistDeg}`);
  console.log(`  (FABRIK-twist: err ${r.errorMm}mm, twist truoc ${r.twistBeforeDeg} do -> sau ${r.twistDeg} do, limited=${r.twistLimited})`);
});

check('76 FABRIK-twist: pole nguoc huong, twist sua ve <= 30.5 do, twistLimited=true', () => {
  const r = solveFabrikTwistLimited(ARM, ARM_TARGET, ARM_L, { polePos: [-0.6, 1.1, 0.6], maxTwistDeg: 30 });
  assert.equal(r.twistLimited, true);
  assert.ok(Math.abs(r.twistDeg) <= 30.5, `twist ${r.twistDeg}`);
  assert.ok(Math.abs(r.twistBeforeDeg) > 30, `twist truoc ${r.twistBeforeDeg} phai vuot cap`);
  assert.ok(r.errorMm < 1, `err ${r.errorMm}mm`);
});

check('76 FABRIK-twist: cap gap 40 do, maxBend <= 40.5', () => {
  const r = solveFabrikTwistLimited(ARM, ARM_TARGET, ARM_L, { polePos: ARM_POLE, maxBendDegPerJoint: 40 });
  assert.ok(r.maxBendDeg <= 40.5, `maxBend ${r.maxBendDeg}`);
});

// --- 3. Jacobian DLS -----------------------------------------------------------
check('76 Jacobian DLS: target trong tam, err < 1mm, <= 50 vong', () => {
  const r = solveJacobianDls(ARM, ARM_TARGET, ARM_L);
  assert.equal(r.converged, true);
  assert.equal(r.reachable, true);
  assert.ok(r.errorMm < 1, `err ${r.errorMm}mm`);
  assert.ok(r.iterations <= 50, `it ${r.iterations}`);
  assert.equal(r.jointAnglesDeg.length, 3);
  console.log(`  (DLS: err ${r.errorMm}mm, ${r.iterations} vong, goc khop ${r.jointAnglesDeg.join('/')}, damping ${r.damping})`);
});

check('76 Jacobian DLS: target gan thang hang (9,4mm duoi max reach), hoi tu, err < 1mm', () => {
  // Target cach root 0.7506m < maxReach 0.76m (trong tam, chi 9,4mm duoi max).
  const r = solveJacobianDls(ARM, [-0.98, 1.41, 0.03], ARM_L);
  assert.equal(r.reachable, true);
  assert.equal(r.converged, true);
  assert.ok(r.errorMm < 1, `err ${r.errorMm}mm`);
  console.log(`  (DLS gan thang hang: err ${r.errorMm}mm, ${r.iterations} vong)`);
});

check('76 Jacobian DLS: target sau lung (can xoay ~180 do), cuc tieu dia phuong — bao that', () => {
  // Target [0.5,1.41,0] cach root 0.73m < maxReach 0.76m (TOI DUOC) nhung
  // doi hoi xoay tay vong lai sau lung: DLS tu the thang bi ket cuc tieu
  // dia phuong — converged=false, sai so bao that (khong gia vo xong).
  const r = solveJacobianDls(ARM, [0.5, 1.41, 0], ARM_L);
  assert.equal(r.reachable, true);
  assert.equal(r.converged, false);
  assert.ok(r.errorMm > 100, `err ${r.errorMm}mm phai lon (ket cuc tieu)`);
  assert.equal(r.iterations, 50);
  console.log(`  (DLS cuc tieu dia phuong: err ${r.errorMm}mm sau ${r.iterations} vong — gioi han that, dung FABRIK/CCD cho case nay)`);
});

check('76 Jacobian DLS: target ngoai tam, reachable=false, converged=false', () => {
  const r = solveJacobianDls(ARM, [5, 5, 5], ARM_L);
  assert.equal(r.reachable, false);
  assert.equal(r.converged, false);
  assert.ok(r.errorMm > 1000, `err ${r.errorMm}mm`);
});

// --- 4. Three-bone -------------------------------------------------------------
check('76 three-bone: target trong tam, err 0mm, midBend gan 25 do (+-5)', () => {
  const r = solveThreeBone(ARM[0], ARM_TARGET, ARM_POLE, ARM_L);
  assert.equal(r.reachable, true);
  assert.equal(r.clamped, false);
  assert.ok(r.errorMm < 0.01, `err ${r.errorMm}mm`);
  approx(r.midBendDeg, 25, 5, 'midBend');
  assert.ok(r.elbowAngleDeg > 0 && r.elbowAngleDeg < 180, `elbow ${r.elbowAngleDeg}`);
  assert.ok(r.wristAngleDeg > 0 && r.wristAngleDeg < 180, `wrist ${r.wristAngleDeg}`);
  // Do dai doan duoc giu nguyen tuyet doi.
  for (let i = 0; i < 3; i++) {
    const d = Math.hypot(...[0, 1, 2].map((k) => r.points[i + 1][k] - r.points[i][k]));
    approx(d, ARM_L[i], 1e-9, `doan ${i}`);
  }
  console.log(`  (three-bone: err ${r.errorMm}mm, ${r.iterations} ung vien, elbow ${r.elbowAngleDeg} do, wrist ${r.wristAngleDeg} do, midBend ${r.midBendDeg} do)`);
});

check('76 three-bone: target ngoai tam, clamped=true, err = khoang vuot (>1000mm)', () => {
  const r = solveThreeBone(ARM[0], [5, 5, 5], ARM_POLE, ARM_L);
  assert.equal(r.reachable, false);
  assert.equal(r.clamped, true);
  assert.ok(r.errorMm > 1000, `err ${r.errorMm}mm`);
});

// --- 5. Full-body --------------------------------------------------------------
const FB_SPINE = { points: [[0, 0.92, 0], [0, 1.08, 0], [0, 1.29, 0], [0, 1.45, 0], [0, 1.56, 0]], target: [0.05, 1.5, 0.1], lengths: [0.16, 0.21, 0.16, 0.11] };
const FB_LEGS = [
  { name: 'leg_L', points: [[0, 0.92, 0], [-0.11, 0.5, 0], [-0.11, 0.08, 0.05], [-0.11, 0.03, 0.1]], target: [-0.2, 0.03, 0.25], lengths: [0.42, 0.42, 0.14] },
  { name: 'leg_R', points: [[0, 0.92, 0], [0.11, 0.5, 0], [0.11, 0.08, 0.05], [0.11, 0.03, 0.1]], target: [0.2, 0.03, -0.1], lengths: [0.42, 0.42, 0.14] },
];
const FB_ARMS = [
  { name: 'arm_L', points: [[-0.23, 1.41, 0], [-0.53, 1.41, 0], [-0.81, 1.41, 0], [-0.99, 1.41, 0]], target: [-0.6, 1.0, 0.4], lengths: [0.30, 0.28, 0.18] },
  { name: 'arm_R', points: [[0.23, 1.41, 0], [0.53, 1.41, 0], [0.81, 1.41, 0], [0.99, 1.41, 0]], target: [0.6, 1.0, 0.4], lengths: [0.30, 0.28, 0.18] },
];
const FB_OFFSETS = { arm_L: [-0.23, 0.12, 0], arm_R: [0.23, 0.12, 0] };

check('76 full-body: 5 chain, maxErr < 1mm, allConverged, balanced, shift 0', () => {
  const r = solveFullBodyIk({ spine: FB_SPINE, legs: FB_LEGS, arms: FB_ARMS, shoulderOffsets: FB_OFFSETS });
  assert.ok(r.maxErrorMm < 1, `maxErr ${r.maxErrorMm}mm`);
  assert.equal(r.allConverged, true);
  assert.equal(r.balanced, true);
  assert.equal(r.balanceShiftMm, 0);
  assert.equal(r.shoulderMode, 'translate');
  assert.equal(r.legs.length, 2);
  assert.equal(r.arms.length, 2);
  console.log(`  (full-body: maxErr ${r.maxErrorMm}mm, spine ${r.spine.errorMm}mm, chan ${r.legs.map((l) => l.errorMm).join('/')}, tay ${r.arms.map((a) => a.errorMm).join('/')}, ${r.iterations} pass)`);
});

check('76 full-body: hips lech 0.22m, dich ve trong da giac, balanced=true, shift ~30mm', () => {
  const spine = { points: [[0.22, 0.80, 0], [0.22, 0.96, 0], [0.22, 1.17, 0], [0.22, 1.33, 0], [0.22, 1.44, 0]], target: [0.25, 1.40, 0.1], lengths: [0.16, 0.21, 0.16, 0.11] };
  const legs = [
    { name: 'leg_L', points: [[0.22, 0.80, 0], [-0.11, 0.40, 0], [-0.11, 0.03, 0.05]], target: [-0.11, 0.03, 0.05], lengths: [0.42, 0.42] },
    { name: 'leg_R', points: [[0.22, 0.80, 0], [0.11, 0.40, 0], [0.11, 0.03, 0.05]], target: [0.11, 0.03, 0.05], lengths: [0.42, 0.42] },
  ];
  const arms = [
    { name: 'arm_L', points: [[-0.01, 1.29, 0], [-0.31, 1.29, 0], [-0.59, 1.29, 0], [-0.77, 1.29, 0]], target: [-0.4, 0.95, 0.35], lengths: [0.30, 0.28, 0.18] },
    { name: 'arm_R', points: [[0.45, 1.29, 0], [0.75, 1.29, 0], [1.03, 1.29, 0], [1.21, 1.29, 0]], target: [0.7, 0.95, 0.35], lengths: [0.30, 0.28, 0.18] },
  ];
  const r = solveFullBodyIk({ spine, legs, arms, shoulderOffsets: FB_OFFSETS });
  assert.equal(r.balanced, true);
  assert.ok(r.balanceShiftMm > 20 && r.balanceShiftMm < 40, `shift ${r.balanceShiftMm}mm`);
  assert.ok(r.maxErrorMm < 2, `maxErr ${r.maxErrorMm}mm`);
  assert.ok(r.hipsPos[0] < 0.22, `hips x ${r.hipsPos[0]} phai dich ve trong`);
  console.log(`  (full-body lech: shift ${r.balanceShiftMm}mm, hips x ${r.hipsPos[0].toFixed(3)}, maxErr ${r.maxErrorMm}mm)`);
});

// --- 6. Finger chain 3 ---------------------------------------------------------
const FINGER = [[0, 0, 0], [0.04, 0, 0], [0.07, 0, 0], [0.09, 0, 0]];
const FINGER_L = [0.04, 0.03, 0.02];

check('76 finger-3: target +Y, err 0.2mm, curl trong [0,90], khop giua gap nhieu nhat', () => {
  const r = solveFingerChain3(FINGER, [0.05, 0.04, 0], FINGER_L);
  assert.equal(r.converged, true);
  assert.ok(r.errorMm < 1, `err ${r.errorMm}mm`);
  assert.equal(r.curlDeg.length, 3);
  for (const c of r.curlDeg) assert.ok(c >= 0 && c <= 90, `curl ${c}`);
  assert.ok(r.curlDeg[1] > 30, `curl giua ${r.curlDeg[1]}`);
  assert.equal(r.spreadDeg, 0);
  console.log(`  (finger +Y: err ${r.errorMm}mm, ${r.iterations} vong, curl ${r.curlDeg.join('/')}, spread ${r.spreadDeg})`);
});

check('76 finger-3: target -Y doi xung, curl am doi xung (+-0.5 do), err < 1mm', () => {
  const a = solveFingerChain3(FINGER, [0.05, 0.04, 0], FINGER_L);
  const b = solveFingerChain3(FINGER, [0.05, -0.04, 0], FINGER_L);
  assert.equal(b.converged, true);
  assert.ok(b.errorMm < 1, `err ${b.errorMm}mm`);
  for (let i = 0; i < 3; i++) approx(b.curlDeg[i], -a.curlDeg[i], 0.5, `curl[${i}]`);
});

check('76 finger-3: target ngoai tam, reachable=false, err = 410mm', () => {
  const r = solveFingerChain3(FINGER, [0.5, 0, 0], FINGER_L);
  assert.equal(r.reachable, false);
  assert.equal(r.converged, false);
  approx(r.errorMm, 410, 0.5, 'err');
});

// --- 7. Spline 2-target --------------------------------------------------------
const SPINE_PTS = [[0, 0.92, 0], [0, 1.08, 0], [0, 1.29, 0], [0, 1.45, 0], [0, 1.56, 0]];
const SPINE_L = [0.16, 0.21, 0.16, 0.11];

check('76 spline-2target: end toi duoc, err < 1mm, drift ~0, overflow bao that', () => {
  const r = solveSplineIk2Target(SPINE_PTS, [0, 1.2, 0.35], [0, 1.45, 0.25], SPINE_L);
  assert.ok(r.errorMm < 1, `err ${r.errorMm}mm`);
  assert.ok(r.maxLengthDriftMm < 0.5, `drift ${r.maxLengthDriftMm}mm`);
  assert.ok(r.overflowMm > 0, `overflow ${r.overflowMm}mm (chain dai hon duong cong)`);
  assert.ok(r.maxCurveErrorMm > 0, `curveErr ${r.maxCurveErrorMm}mm (danh doi cong/dich la that)`);
  console.log(`  (spline: err ${r.errorMm}mm, curveErr ${r.maxCurveErrorMm}mm, drift ${r.maxLengthDriftMm}mm, maxBend ${r.maxBendDeg} do, overflow ${r.overflowMm}mm, bendCapped=${r.bendCapped})`);
});

check('76 spline-2target prioritize=bend: maxBend <= 30.5 do', () => {
  const r = solveSplineIk2Target(SPINE_PTS, [0, 1.2, 0.35], [0, 1.45, 0.25], SPINE_L, { prioritize: 'bend' });
  assert.ok(r.maxBendDeg <= 30.5, `maxBend ${r.maxBendDeg}`);
  assert.equal(r.bendCapped, true);
  console.log(`  (spline bend-mode: maxBend ${r.maxBendDeg} do, err ${r.errorMm}mm)`);
});

// --- 8. Look-at chain ----------------------------------------------------------
const NECK = [[0, 1.45, 0], [0, 1.56, 0], [0, 1.67, 0], [0, 1.80, 0]];
const NECK_L = [0.11, 0.11, 0.13];

check('76 lookat-chain: goc nho, residual 0 do, khong clamp', () => {
  const r = solveLookAtChainIk(NECK, [0, 2.2, 0.5], NECK_L);
  assert.ok(r.residualDeg < 0.5, `residual ${r.residualDeg}`);
  assert.equal(r.clamped, false);
  assert.equal(r.yawDeg.length, 3);
  assert.equal(r.pitchDeg.length, 3);
  console.log(`  (lookat nho: residual ${r.residualDeg} do, pitch ${r.pitchDeg.join('/')})`);
});

check('76 lookat-chain: goc lon 104 do vuot cap 90 do, clamped=true, residual ~14 do', () => {
  const r = solveLookAtChainIk(NECK, [0, 1.2, 1.0], NECK_L);
  assert.equal(r.clamped, true);
  assert.ok(r.residualDeg > 10 && r.residualDeg < 20, `residual ${r.residualDeg}`);
  approx(r.totalAngleDeg, 104, 1, 'totalAngle');
});

check('76 lookat-chain: yaw sang phai (chain nghieng), residual 0 do, tong yaw ~73 do', () => {
  // Chain nghieng (forward ban dau co XZ != 0) de yaw do duoc: voi chain
  // thang dung, yaw cua joint dau khong xac dinh (forward thang dung co
  // chieu XZ = 0) va cac joint sau giu nguyen azimuth (cung truc quay).
  const NECK_TILT = [[0, 1.45, 0], [0, 1.56, 0.05], [0, 1.67, 0.10], [0, 1.80, 0.15]];
  const r = solveLookAtChainIk(NECK_TILT, [1.0, 1.9, 0.3], NECK_L);
  assert.ok(r.residualDeg < 0.5, `residual ${r.residualDeg}`);
  const yawSum = r.yawDeg.reduce((a, b) => a + b, 0);
  assert.ok(yawSum > 10, `tong yaw ${yawSum}`);
  approx(yawSum, 73.3, 0.5, 'tong yaw');
  console.log(`  (lookat yaw: residual ${r.residualDeg} do, yaw ${r.yawDeg.join('/')}, pitch ${r.pitchDeg.join('/')})`);
});

// --- 9. Balance root -----------------------------------------------------------
const BAL_LEGS = [
  { name: 'leg_L', points: [[0.22, 0.80, 0], [-0.11, 0.40, 0], [-0.11, 0.03, 0.05]], target: [-0.11, 0.03, 0.05], lengths: [0.42, 0.42] },
  { name: 'leg_R', points: [[0.22, 0.80, 0], [0.11, 0.40, 0], [0.11, 0.03, 0.05]], target: [0.11, 0.03, 0.05], lengths: [0.42, 0.42] },
];

check('76 balance-root: hips lech 0.22m, dich 29.9mm ve trong, balanced, chan err < 1mm', () => {
  const r = solveBalanceRootIk(BAL_LEGS, [0.22, 0.80, 0], [0, 0.1, 0]);
  assert.equal(r.balanced, true);
  approx(r.shiftMm, 29.9, 1, 'shiftMm');
  assert.ok(r.maxErrorMm < 1, `maxErr ${r.maxErrorMm}mm`);
  assert.ok(r.iterations <= 10, `it ${r.iterations}`);
  console.log(`  (balance-root: shift ${r.shiftMm}mm, ${r.iterations} vong, chan err ${r.maxErrorMm}mm, hips x ${r.hipsPos[0].toFixed(3)})`);
});

check('76 balance-root: da can bang san, shift 0, 1 vong', () => {
  const r = solveBalanceRootIk(BAL_LEGS, [0, 0.80, 0], [0, 0.1, 0]);
  assert.equal(r.balanced, true);
  assert.equal(r.shiftMm, 0);
  assert.equal(r.iterations, 1);
  assert.ok(r.maxErrorMm < 1, `maxErr ${r.maxErrorMm}mm`);
});

// ===========================================================================
console.log('');
console.log(`TEST 76-ik-solvers: ${pass} passed, ${fail} failed (total ${pass + fail})`);
if (fail > 0) {
  console.log('FAILURES:');
  for (const name of failures) console.log(`  - ${name}`);
  process.exit(1);
}
