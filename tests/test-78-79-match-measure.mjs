// tests/test-78-79-match-measure.mjs — RIGA 2.4 IK/FK MO RONG (module 78 + 79)
// Node-only, khong browser, khong three. Chay: node tests/test-78-79-match-measure.mjs
// Exit 1 khi co FAIL. Do that: sai so (do/mm), tam voi (m), goc khop (do),
// round-trip preset (%) — khong chi "ton tai".
import assert from 'node:assert/strict';

import { PROFILE as HUMAN } from '../js/riga2/03-profiles-human.js';
import {
  computeFkWorld, normalizeChainSpec, snapFkToIk, createIkState,
} from '../js/riga2/68-ikfk-global.js';
import {
  blendIkFkPerJoint, blendIkFkPerJointMeasured,
  snapIkToFkMeasured, snapFkToIkMeasured,
  blendWeightFromDistance, autoSwitchByDistance, autoSwitchAllByDistance,
} from '../js/riga2/78-ikfk-match.js';
import {
  measureChainReachability, measureAllChainsReachability,
  measureJointAngles, measureJointAnglesAlongPath,
  checkOverextension, checkFlip, checkChainWarnings,
  createIkPreset, serializeIkPreset, parseIkPreset, applyIkPreset, ikPresetRoundTrip,
} from '../js/riga2/79-ikfk-measure.js';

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
const approxVec = (a, b, tol, label) => {
  assert.equal(a.length, b.length, `${label}: do dai vec khac`);
  a.forEach((v, i) => approx(v, b[i], tol, `${label}[${i}]`));
};

const CHAINS = Object.entries(HUMAN.ikChains).map(([name, c]) => normalizeChainSpec(HUMAN, { name, ...c }));
const ARM_L = CHAINS.find((c) => c.name === 'arm_L');
const LEG_L = CHAINS.find((c) => c.name === 'leg_L');
const BENT_POSE = {
  upperArm_L: { rotDeg: [0, 0, -60] },
  lowerArm_L: { rotDeg: [0, 0, -40] },
  upperArm_R: { rotDeg: [0, 0, 30] },
  lowerArm_R: { rotDeg: [0, 0, 20] },
  upperLeg_L: { rotDeg: [20, 0, 0] },
  lowerLeg_L: { rotDeg: [-30, 0, 0] },
};

// ===========================================================================
// MODULE 78 — BLEND THEO TUNG KHOP
// ===========================================================================
check('78 blend per-joint: w=0 giu FK, w=1 lay IK, w=0.5 giua (-45 do)', () => {
  const fk = { upperArm_L: { rotDeg: [0, 0, 0] }, lowerArm_L: { rotDeg: [0, 0, 0] } };
  const ik = { upperArm_L: { rotDeg: [0, 0, -90] }, lowerArm_L: { rotDeg: [0, 0, -40] } };
  const r0 = blendIkFkPerJoint(fk, ik, { upperArm_L: 0, lowerArm_L: 0 });
  approx(r0.pose.upperArm_L.rotDeg[2], 0, 1e-9, 'w=0');
  const r1 = blendIkFkPerJoint(fk, ik, { upperArm_L: 1, lowerArm_L: 1 });
  approx(r1.pose.upperArm_L.rotDeg[2], -90, 1e-9, 'w=1');
  const rh = blendIkFkPerJoint(fk, ik, { upperArm_L: 0.5, lowerArm_L: 1 });
  approx(rh.pose.upperArm_L.rotDeg[2], -45, 1e-9, 'w=0.5 giua');
  approx(rh.pose.lowerArm_L.rotDeg[2], -40, 1e-9, 'lowerArm w=1 lay IK');
  assert.equal(rh.blendedBones.length, 2);
  // Xuong khong co trong weights giu FK.
  const rn = blendIkFkPerJoint(fk, ik, {});
  approx(rn.pose.upperArm_L.rotDeg[2], 0, 1e-9, 'khong co weight -> FK');
  assert.throws(() => blendIkFkPerJoint(fk, ik, { upperArm_L: 1.5 }), /\[0,1\]/);
  assert.throws(() => blendIkFkPerJoint(fk, ik, { khongCo: 0.5 }), /khong co trong pose/);
});

check('78 blend per-joint do that: w=0.5 lech huong 45 do so voi IK day du', () => {
  const fk = { upperArm_L: { rotDeg: [0, 0, 0] }, lowerArm_L: { rotDeg: [0, 0, 0] }, hand_L: { rotDeg: [0, 0, 0] } };
  const ik = { upperArm_L: { rotDeg: [0, 0, -90] }, lowerArm_L: { rotDeg: [0, 0, 0] }, hand_L: { rotDeg: [0, 0, 0] } };
  const r = blendIkFkPerJointMeasured(HUMAN, fk, ik, { upperArm_L: 0.5 }, ARM_L);
  approx(r.deviationDeg, 45, 0.5, 'lech huong');
  assert.ok(r.endErrorMm > 100, `endErr ${r.endErrorMm}mm phai lon (tay lech nhieu)`);
  const rFull = blendIkFkPerJointMeasured(HUMAN, fk, ik, { upperArm_L: 1 }, ARM_L);
  approx(rFull.deviationDeg, 0, 0.01, 'w=1 lech 0');
  approx(rFull.endErrorMm, 0, 0.01, 'w=1 endErr 0');
  console.log(`  (blend w=0.5: lech huong ${r.deviationDeg} do, endErr ${r.endErrorMm}mm)`);
});

// ===========================================================================
// MODULE 78 — SNAP DO THEO TUNG XUONG
// ===========================================================================
check('78 snap IK->FK do theo xuong: maxDirDev < 0.01 do, maxPosErr < 0.01mm, 2 xuong', () => {
  const s1 = snapFkToIk(HUMAN, BENT_POSE, ARM_L);
  const r = snapIkToFkMeasured(HUMAN, BENT_POSE, ARM_L, { pos: s1.targetPos, polePos: s1.polePos });
  assert.equal(r.reachable, true);
  assert.ok(r.maxDirDevDeg < 0.01, `maxDirDev ${r.maxDirDevDeg}`);
  assert.ok(r.maxPosErrMm < 0.01, `maxPosErr ${r.maxPosErrMm}`);
  assert.equal(r.perBone.length, 2);
  assert.deepEqual(r.perBone.map((p) => p.bone), ['lowerArm_L', 'hand_L']);
  for (const p of r.perBone) {
    assert.ok(p.dirDevDeg < 0.01, `${p.bone} dirDev ${p.dirDevDeg}`);
    assert.ok(p.posErrMm < 0.01, `${p.bone} posErr ${p.posErrMm}`);
  }
  console.log(`  (snap IK->FK: maxDirDev ${r.maxDirDevDeg} do, maxPosErr ${r.maxPosErrMm}mm)`);
});

check('78 snap IK->FK do theo xuong: pole co dinh (khong auto-match) cho dev > 1 do — dong ho khong ket 0', () => {
  const s1 = snapFkToIk(HUMAN, BENT_POSE, ARM_L);
  const fixedPole = HUMAN.ikChains.arm_L.pole;
  const r = snapIkToFkMeasured(HUMAN, BENT_POSE, ARM_L, { pos: s1.targetPos, polePos: fixedPole });
  // Do trung khop snap (FK sau snap vs loi giai IK) van ~0; lech that nam o
  // inputDevDeg (pose goc vs pose sau snap khi pole sai huong).
  assert.ok(r.maxDirDevDeg < 0.01, `snap fidelity ${r.maxDirDevDeg}`);
  assert.ok(r.inputDevDeg > 1, `dev pose goc vs snap voi pole co dinh phai > 1 do, nhan ${r.inputDevDeg}`);
  // inputEndErrMm = 0 la DUNG: end effector giu nguyen tai target, chi
  // khuyu xoay sang huong khac (lech nam o huong doan, khong phai vi tri tay).
  approx(r.inputEndErrMm, 0, 0.01, 'endErr bang 0 (tay khong doi vi tri)');
  console.log(`  (snap pole co dinh: inputDev ${r.inputDevDeg} do, inputEndErr ${r.inputEndErrMm}mm — dong ho do that)`);
});

check('78 snap FK->IK do round-trip: dev < 0.01 do, err < 0.01mm', () => {
  const r = snapFkToIkMeasured(HUMAN, BENT_POSE, ARM_L);
  assert.ok(r.roundTripDevDeg < 0.01, `roundTripDev ${r.roundTripDevDeg}`);
  assert.ok(r.roundTripErrMm < 0.01, `roundTripErr ${r.roundTripErrMm}`);
  assert.ok(r.maxDirDevDeg < 0.01, `maxDirDev ${r.maxDirDevDeg}`);
  assert.ok(r.maxPosErrMm < 0.01, `maxPosErr ${r.maxPosErrMm}`);
});

// ===========================================================================
// MODULE 78 — AUTO-SWITCH THEO KHOANG CACH
// ===========================================================================
check('78 blendWeightFromDistance: 0->0, 5->0, 50->1, 27.5->0.5 (smoothstep)', () => {
  assert.equal(blendWeightFromDistance(0), 0);
  assert.equal(blendWeightFromDistance(5), 0);
  assert.equal(blendWeightFromDistance(50), 1);
  assert.equal(blendWeightFromDistance(27.5), 0.5);
  approx(blendWeightFromDistance(16.25), 0.15625, 1e-9, 'smoothstep 1/4');
  assert.throws(() => blendWeightFromDistance(10, 50, 5), /nearMm < farMm/);
});

check('78 auto-switch: fk + target xa 653mm -> IK (switched); ik + target sat 0mm -> FK', () => {
  const fk = computeFkWorld(HUMAN, {});
  const endPos = fk.pos.hand_L; // [-0.99, 1.41, 0]
  const far = [-0.5, 1.1, 0.3];
  const r1 = autoSwitchByDistance(HUMAN, {}, createIkState(CHAINS), ARM_L, {
    currentMode: 'fk', targetPos: far,
  });
  assert.equal(r1.mode, 'ik');
  assert.equal(r1.switched, true);
  approx(r1.distanceMm, 653, 1, 'khoang cach');
  approxVec(r1.ikState.targets.arm_L.pos, endPos, 0.001, 'target IK = vi tri FK (snap)');
  // Ik -> FK: target nam ngay tai effector (dist 0 < exit 5mm).
  const ikState = createIkState(CHAINS);
  ikState.targets.arm_L.pos = [...endPos];
  const r2 = autoSwitchByDistance(HUMAN, {}, ikState, ARM_L, { currentMode: 'ik' });
  assert.equal(r2.mode, 'fk');
  assert.equal(r2.switched, true);
  approx(r2.distanceMm, 0, 0.001, 'dist 0');
  console.log(`  (auto-switch: fk->ik o ${r1.distanceMm}mm; ik->fk o ${r2.distanceMm}mm)`);
});

check('78 auto-switch hysteresis: dist 10mm (giua 5 va 20) khong doi mode, ca 2 chieu', () => {
  const fk = computeFkWorld(HUMAN, {});
  const endPos = fk.pos.hand_L;
  const near = [endPos[0] + 0.01, endPos[1], endPos[2]]; // 10mm
  const r1 = autoSwitchByDistance(HUMAN, {}, createIkState(CHAINS), ARM_L, { currentMode: 'fk', targetPos: near });
  assert.equal(r1.mode, 'fk');
  assert.equal(r1.switched, false);
  approx(r1.distanceMm, 10, 0.01, 'dist 10mm');
  const ikState = createIkState(CHAINS);
  ikState.targets.arm_L.pos = [...near];
  const r2 = autoSwitchByDistance(HUMAN, {}, ikState, ARM_L, { currentMode: 'ik' });
  assert.equal(r2.mode, 'ik');
  assert.equal(r2.switched, false);
  assert.throws(() => autoSwitchByDistance(HUMAN, {}, createIkState(CHAINS), ARM_L, { enterIkMm: 5, exitIkMm: 20 }), /hysteresis/);
});

check('78 auto-switch all: 4 chain target xa -> ca 4 sang IK', () => {
  const fk = computeFkWorld(HUMAN, {});
  const targets = {};
  for (const c of CHAINS) {
    const e = fk.pos[c.endBone];
    targets[c.name] = [e[0] + 0.3, e[1] - 0.2, e[2] + 0.2];
  }
  const r = autoSwitchAllByDistance(HUMAN, {}, createIkState(CHAINS), CHAINS, { targetPositions: targets });
  assert.deepEqual(r.switchedChains.sort(), ['arm_L', 'arm_R', 'leg_L', 'leg_R']);
  assert.deepEqual(Object.values(r.modes), ['ik', 'ik', 'ik', 'ik']);
  assert.ok(r.maxDistanceMm > 100, `maxDist ${r.maxDistanceMm}mm`);
});

// ===========================================================================
// MODULE 79 — REACHABILITY
// ===========================================================================
check('79 reachability arm_L: max 0.46m, min 0.10m, 320/576 toi duoc (55.56%), vung chet 128+128', () => {
  // Dung radiiFrac rieng (khong co 1.0 dung bien): ban kinh dung = maxReach
  // nhay cam voi float (huong Fibonacci khong co do dai dung 1) — 17/64 mau
  // o bien bi tinh ngoai tam voi; tranh bien de so dem on dinh.
  const r = measureChainReachability(HUMAN, ARM_L, { radiiFrac: [0.05, 0.15, 0.25, 0.5, 0.75, 0.9, 0.98, 1.05, 1.25] });
  approx(r.maxReachM, 0.46, 0.001, 'maxReach');
  approx(r.minReachM, 0.10, 0.001, 'minReach');
  assert.equal(r.samples, 576);
  assert.equal(r.reachableCount, 320);
  assert.equal(r.unreachableCount, 256);
  approx(r.reachabilityRatio, 0.5556, 0.0001, 'ratio');
  assert.equal(r.deadZones.length, 2);
  assert.equal(r.deadZones[0].kind, 'inner');
  assert.equal(r.deadZones[0].count, 128);
  assert.equal(r.deadZones[1].kind, 'outer');
  assert.equal(r.deadZones[1].count, 128);
  assert.ok(r.worstDirection.excessMm > 0, 'worstDirection co excess');
  console.log(`  (arm_L: tam voi ${r.minReachM}–${r.maxReachM}m, toi duoc ${r.reachableCount}/${r.samples} = ${(r.reachabilityRatio * 100).toFixed(2)}%)`);
});

check('79 reachability all: 4 chain, 2304 mau, ti le chung do duoc', () => {
  const r = measureAllChainsReachability(HUMAN, CHAINS);
  assert.equal(r.totalSamples, 2304);
  assert.ok(r.totalReachable > 0 && r.totalReachable < r.totalSamples, `reachable ${r.totalReachable}`);
  assert.equal(r.perChain.length, 4);
  // Chan dai hon tay: maxReach chan 0.84m > tay 0.46m.
  const leg = r.perChain.find((c) => c.chain === 'leg_L');
  approx(leg.maxReachM, 0.84, 0.01, 'leg maxReach');
  console.log(`  (all chains: ${r.totalReachable}/${r.totalSamples} = ${(r.overallRatio * 100).toFixed(2)}% toi duoc)`);
});

// ===========================================================================
// MODULE 79 — GOC KHOP
// ===========================================================================
check('79 goc khop: rest elbow 180 do / bend 0 / wrist 0; bent arm elbow 140 do', () => {
  const rest = measureJointAngles(HUMAN, {}, ARM_L);
  approx(rest.elbowAngleDeg, 180, 0.01, 'rest elbow');
  approx(rest.bendDeg, 0, 0.01, 'rest bend');
  approx(rest.wristAngleDeg, 0, 0.01, 'rest wrist');
  const bent = measureJointAngles(HUMAN, BENT_POSE, ARM_L);
  approx(bent.elbowAngleDeg, 140, 0.01, 'bent elbow (180-40)');
  approx(bent.bendDeg, 40, 0.01, 'bent bend');
  approx(bent.wristAngleDeg, 0, 0.01, 'bent wrist (co tay khong xoay)');
  console.log(`  (arm_L: rest elbow ${rest.elbowAngleDeg} do -> bent ${bent.elbowAngleDeg} do)`);
});

check('79 goc khop chan: bent leg knee 143.21 do / bend 36.79 do', () => {
  // Khong phai 150 do: foot_L co offset [0,-0.42,+0.05] — ban chan lech
  // +0.05m ve truoc so voi duong co chan, nen goc tai goi (hip-knee-foot)
  // la 143.21 do, khong phai goc giua 2 doan xuong thuan (150 do).
  const bent = measureJointAngles(HUMAN, BENT_POSE, LEG_L);
  approx(bent.elbowAngleDeg, 143.211, 0.05, 'knee interior');
  approx(bent.bendDeg, 36.789, 0.05, 'knee bend');
});

check('79 goc khop theo path: 3 pose, min elbow 140, max 180, maxBend 40', () => {
  const r = measureJointAnglesAlongPath(HUMAN, [
    { time: 0, pose: {} },
    { time: 0.1, pose: BENT_POSE },
    { time: 0.2, pose: {} },
  ], ARM_L);
  assert.equal(r.frames, 3);
  approx(r.minElbowDeg, 140, 0.01, 'min elbow');
  approx(r.maxElbowDeg, 180, 0.01, 'max elbow');
  approx(r.maxBendDeg, 40, 0.01, 'max bend');
});

// ===========================================================================
// MODULE 79 — CANH BAO
// ===========================================================================
check('79 overextension: target [5,5,5] vuot tam voi >7000mm, severity 1', () => {
  const r = checkOverextension(HUMAN, {}, ARM_L, [5, 5, 5]);
  assert.equal(r.overextended, true);
  assert.ok(r.overextensionMm > 7000, `over ${r.overextensionMm}mm`);
  assert.equal(r.severity, 1);
  assert.equal(r.warnings[0].type, 'overextension');
  console.log(`  (overextension: ${r.overextensionMm}mm, severity ${r.severity})`);
});

check('79 overextension: rest pose gan duoi thang (elbow 180) -> nearStraight, severity > 0', () => {
  const r = checkOverextension(HUMAN, {}, ARM_L);
  assert.equal(r.overextended, false);
  assert.equal(r.nearStraight, true);
  assert.ok(r.severity > 0, `severity ${r.severity}`);
  assert.equal(r.warnings[0].type, 'near-straight');
});

check('79 overextension: gap khuyu 150 do vuot max 145 -> limitViolated', () => {
  const pose = { upperArm_L: { rotDeg: [0, 0, 0] }, lowerArm_L: { rotDeg: [0, 0, -150] } };
  const r = checkOverextension(HUMAN, pose, ARM_L);
  assert.equal(r.limitViolated, true);
  approx(r.bendDeg, 150, 0.01, 'bend');
  assert.equal(r.warnings[0].type, 'limit');
});

check('79 overextension: bent pose binh thuong -> khong canh bao, severity 0', () => {
  const r = checkOverextension(HUMAN, BENT_POSE, ARM_L);
  assert.equal(r.warnings.length, 0);
  assert.equal(r.severity, 0);
});

check('79 flip: goi gap doi huong (pole ~180 do) -> flipped=true; cung pose -> false', () => {
  // Gap goi ve truoc (+Z) vs ve sau (-Z): huong gap doi nhau gan 180 do.
  // (Gap khuyu tay doi xung trai/phai chi lech pole ~29 do — huong gap van
  // cung phia -X — nen KHONG phai flip; dung goi de test flip manh.)
  const poseA = { upperLeg_L: { rotDeg: [30, 0, 0] }, lowerLeg_L: { rotDeg: [-60, 0, 0] } };
  const poseB = { upperLeg_L: { rotDeg: [-30, 0, 0] }, lowerLeg_L: { rotDeg: [60, 0, 0] } };
  const r = checkFlip(HUMAN, poseA, poseB, LEG_L);
  assert.equal(r.flipped, true);
  assert.ok(r.poleAngleDeg > 170, `poleAngle ${r.poleAngleDeg}`);
  const same = checkFlip(HUMAN, poseA, poseA, LEG_L);
  assert.equal(same.flipped, false);
  approx(same.poleAngleDeg, 0, 0.01, 'cung pose angle 0');
  console.log(`  (flip: poleAngle ${r.poleAngleDeg} do, severity ${r.severity})`);
});

check('79 checkChainWarnings: gom overextension + flip, severity = max', () => {
  const poseA = { upperLeg_L: { rotDeg: [30, 0, 0] }, lowerLeg_L: { rotDeg: [-60, 0, 0] } };
  const poseB = { upperLeg_L: { rotDeg: [-30, 0, 0] }, lowerLeg_L: { rotDeg: [60, 0, 0] } };
  const r = checkChainWarnings(HUMAN, poseB, LEG_L, { prevPose: poseA, targetPos: [5, 5, 5] });
  assert.ok(r.warnings.length >= 2, `warnings ${r.warnings.length}`);
  assert.ok(r.warnings.some((w) => w.type === 'flip'), 'co flip');
  assert.ok(r.warnings.some((w) => w.type === 'overextension'), 'co overextension');
  assert.equal(r.severity, 1);
});

// ===========================================================================
// MODULE 79 — PRESET IK
// ===========================================================================
check('79 preset: tao -> serialize -> parse -> round-trip khop 100%, apply ra ikState', () => {
  const p = createIkPreset('Reach Forward', {
    targets: {
      arm_L: { pos: [-0.5, 1.1, 0.3], polePos: [-0.6, 1.1, -0.4] },
      arm_R: { pos: [0.5, 1.1, 0.3], polePos: [0.6, 1.1, -0.4] },
    },
    weights: { arm_L: 1, arm_R: 0.8 },
    solver: 'fabrik',
    poleDistance: 0.3,
    meta: { author: 'riga24' },
  });
  assert.equal(p.version, 1);
  assert.equal(p.kind, 'ik-preset');
  const rt = ikPresetRoundTrip(p);
  assert.equal(rt.ok, true);
  assert.equal(rt.equal, true);
  const json = serializeIkPreset(p);
  const back = parseIkPreset(json);
  assert.deepEqual(back.targets, p.targets);
  assert.deepEqual(back.weights, p.weights);
  assert.equal(back.solver, 'fabrik');
  const applied = applyIkPreset(back);
  approxVec(applied.targets.arm_L.pos, [-0.5, 1.1, 0.3], 1e-9, 'applied pos');
  approxVec(applied.targets.arm_L.polePos, [-0.6, 1.1, -0.4], 1e-9, 'applied pole');
  assert.deepEqual(applied.targets.arm_L.scale, [1, 1, 1]);
  assert.equal(applied.solver, 'fabrik');
  console.log(`  (preset '${p.name}': round-trip ok=${rt.ok}, ${Object.keys(p.targets).length} target, solver ${p.solver})`);
});

check('79 preset: solver la, weight vuot [0,1], JSON hong, thieu target -> throw', () => {
  assert.throws(() => createIkPreset('X', { targets: { arm_L: { pos: [0, 0, 0] } }, solver: 'nope' }), /solver/);
  assert.throws(() => createIkPreset('X', { targets: { arm_L: { pos: [0, 0, 0] } }, weights: { arm_L: 2 } }), /\[0,1\]/);
  assert.throws(() => createIkPreset('X', { targets: {} }), /it nhat 1 target/);
  assert.throws(() => parseIkPreset('{khong phai json'), /JSON khong hop le/);
  assert.throws(() => parseIkPreset('{"kind":"khac","version":1}'), /ik-preset/);
  assert.throws(() => serializeIkPreset({ name: 'X' }), /khong hop le/);
});

// ===========================================================================
console.log('');
console.log(`TEST 78-79-match-measure: ${pass} passed, ${fail} failed (total ${pass + fail})`);
if (fail > 0) {
  console.log('FAILURES:');
  for (const name of failures) console.log(`  - ${name}`);
  process.exit(1);
}
