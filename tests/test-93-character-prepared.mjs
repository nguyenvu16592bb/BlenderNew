// tests/test-93-character-prepared.mjs — RIGA 2.4 "Character Prepared" (module 93)
// Node-only, không browser, không three. Chạy: node tests/test-93-character-prepared.mjs
// Exit 1 khi có FAIL. Đo thật, không chỉ đếm pass:
//   root về (0,0,0); chân chạm y=0 (< 1 mm); cao đúng 1,8 m (cả 1,0 / 1,7 m);
//   rotation/scale về 0/1 giữ tư thế; tên đổi đúng quy ước; tách mesh tăng
//   đúng số mesh; vị trí bộ phận lệch 0; đối xứng đo đúng; snapshot restore
//   lệch 0; T-pose ~90° (±2°), A-pose ~45° (±2°); run-all 12 bước pass +
//   dừng đúng bước lỗi cố tình gây ra.
import assert from 'node:assert/strict';

import { getProfile as getHumanProfile } from '../js/riga2/03-profiles-human.js';
import { profileToSkeleton } from '../js/riga2/27-bone-factory.js';
import {
  CHARACTER_PREPARED_VERSION, PREPARED_HEIGHTS_M, CHARACTER_PREPARED_STEPS,
  describeCharacterPreparedWindow,
  setRootPosition, groundFeet, normalizeScale, applyRotation, applyScale,
  normalizeOneName, normalizeNames, splitMeshByParts, assignMeshParts,
  verifyPartPositions, partCentroids, checkSymmetry,
  measureRigDeviation, countRigSize, createBackup, restoreBackup,
  measureArmAngle, setStandardPose, restorePose,
  saveCharacterPrepared, attachCharacterPreparedToProject,
  runAllPreparedSteps, measureRigHeightM, mapBoneToPart,
} from '../js/riga2/93-character-prepared.js';

let pass = 0, fail = 0;
const failures = [];
function check(name, fn) {
  try { fn(); pass++; console.log(`PASS ${name}`); }
  catch (e) { fail++; failures.push(name); console.log(`FAIL ${name} — ${e.message}`); }
}
const approx = (a, b, tol, label) => {
  assert.ok(Math.abs(a - b) <= tol, `${label}: ${a} != ${b} (tol ${tol})`);
};
const approxVec = (a, b, tol, label) => {
  assert.equal(a.length, b.length, `${label}: độ dài khác`);
  a.forEach((v, i) => approx(v, b[i], tol, `${label}[${i}]`));
};

// --- Fixture: skeleton human 1,8 m + 1 mesh gộp 29 đỉnh, đối xứng X ---------
// Mesh (y gốc, chưa nổi): đầu 4, thân 5, tay L/R 4+4, chân L/R 6+6 (gồm đế y=0).
const HEAD_V = [[0, 1.80, 0], [-0.06, 1.72, 0], [0.06, 1.72, 0], [0, 1.66, 0.06]];
const TORSO_V = [[-0.10, 1.20, 0], [0.10, 1.20, 0], [-0.10, 1.05, 0], [0.10, 1.05, 0], [0, 1.20, 0.10]];
const ARM_L_V = [[-0.60, 1.41, 0], [-0.85, 1.41, 0], [-0.60, 1.46, 0], [-0.85, 1.46, 0]];
const ARM_R_V = [[0.60, 1.41, 0], [0.85, 1.41, 0], [0.60, 1.46, 0], [0.85, 1.46, 0]];
const LEG_L_V = [[-0.11, 0.60, 0], [-0.16, 0.60, 0], [-0.11, 0.30, 0], [-0.16, 0.30, 0], [-0.11, 0.00, 0.05], [-0.11, 0.00, 0.17]];
const LEG_R_V = [[0.11, 0.60, 0], [0.16, 0.60, 0], [0.11, 0.30, 0], [0.16, 0.30, 0], [0.11, 0.00, 0.05], [0.11, 0.00, 0.17]];
const MESH_V = [...HEAD_V, ...TORSO_V, ...ARM_L_V, ...ARM_R_V, ...LEG_L_V, ...LEG_R_V];
// Tam giác theo từng cụm 4 đỉnh đầu (đế giày không có tam giác).
const MESH_I = [
  0, 1, 3, 0, 3, 2,          // đầu
  4, 6, 7, 4, 7, 5,          // thân
  9, 10, 12, 9, 12, 11,      // tay L
  13, 14, 16, 13, 16, 15,    // tay R
  17, 19, 20, 17, 20, 18,    // chân L
  23, 25, 26, 23, 26, 24,    // chân R
];

function makeRig({ root, floatY = 0, scaleLocal = 1 } = {}) {
  const skeleton = profileToSkeleton(getHumanProfile());
  if (scaleLocal !== 1) {
    for (const b of skeleton.bones) {
      b.pos = b.pos.map((v) => v * scaleLocal);
      b.lengthM *= scaleLocal;
    }
  }
  if (floatY !== 0) {
    for (const b of skeleton.bones) b.pos[1] += floatY;
  }
  const positions = MESH_V.map(([x, y, z]) => [x, y * scaleLocal + floatY, z]);
  return {
    skeleton,
    pose: {},
    meshes: [{ name: 'Body', positions, indices: [...MESH_I] }],
    root: root ?? { position: [0, 0, 0], rotationDeg: [0, 0, 0], scale: [1, 1, 1] },
    weights: {},
  };
}
function armsDownPose() {
  return {
    upperArm_L: { rotDeg: [0, 0, 90] },
    upperArm_R: { rotDeg: [0, 0, -90] },
    lowerArm_L: { rotDeg: [0, 0, 0] },
    lowerArm_R: { rotDeg: [0, 0, 0] },
  };
}

// ===========================================================================
// 0. Khung cửa sổ
// ===========================================================================
check('93 khung: 12 bước đúng id/thứ tự + tên phiên bản', () => {
  const w = describeCharacterPreparedWindow();
  assert.equal(w.id, 'character-prepared');
  assert.equal(w.stepCount, 12);
  assert.equal(w.versionName, 'Character_Prepared');
  assert.deepEqual(w.steps.map((s) => s.id), CHARACTER_PREPARED_STEPS.map((s) => s.id));
  assert.deepEqual(w.steps.map((s) => s.id), [
    'root-position', 'ground-feet', 'normalize-scale', 'apply-rotation',
    'apply-scale', 'normalize-names', 'split-mesh', 'verify-part-positions',
    'check-symmetry', 'backup', 'standard-pose', 'save-version']);
  assert.deepEqual(PREPARED_HEIGHTS_M, [1.0, 1.7, 1.8]);
  assert.equal(CHARACTER_PREPARED_VERSION, 'Character_Prepared');
});

// ===========================================================================
// 1. Root Position
// ===========================================================================
check('93 b1: root [0.3,0.1,-0.2] -> (0,0,0), đo đúng quãng dời', () => {
  const rig = makeRig({ root: { position: [0.3, 0.1, -0.2], rotationDeg: [0, 0, 0], scale: [1, 1, 1] } });
  const r = setRootPosition(rig);
  assert.equal(r.status, 'pass');
  assert.deepEqual(r.before, [0.3, 0.1, -0.2]);
  assert.deepEqual(r.after, [0, 0, 0]);
  assert.deepEqual(r.rig.root.position, [0, 0, 0]);
  approx(r.details.movedMm, 374.17, 0.01, 'movedMm');
  // Input không bị mutate.
  assert.deepEqual(rig.root.position, [0.3, 0.1, -0.2]);
  // Đã ở gốc thì pass, không dời.
  const r2 = setRootPosition(r.rig);
  assert.equal(r2.details.movedMm, 0);
});
check('93 b1: target tùy chọn [0,0,1] nhận đúng', () => {
  const r = setRootPosition(makeRig(), { target: [0, 0, 1] });
  assert.deepEqual(r.after, [0, 0, 1]);
  assert.throws(() => setRootPosition(makeRig(), { target: [0, NaN, 0] }), /target/);
});

// ===========================================================================
// 2. Đưa chân về mặt đất
// ===========================================================================
check('93 b2: rig nổi 50 mm -> chân chạm y=0, trước 50 mm sau 0 mm', () => {
  const rig = makeRig({ floatY: 0.05 });
  const r = groundFeet(rig);
  assert.equal(r.status, 'pass');
  assert.equal(r.before, 50);
  assert.equal(r.after, 0);
  assert.equal(r.unit, 'mm');
  assert.equal(r.details.shiftMm, -50);
  assert.deepEqual(r.details.floating, []);
  assert.equal(r.details.perFoot.length, 2);
  assert.ok(r.details.perFoot.every((f) => f.gapMm === 0), `gaps: ${JSON.stringify(r.details.perFoot)}`);
  // Đế giày (mesh min y) đúng 0 sau khi hạ.
  const minY = Math.min(...r.rig.meshes[0].positions.map((p) => p[1]));
  approx(minY, 0, 1e-9, 'mesh min y');
  // Xương ngón chân đúng 0,02 m (đế 0 + cổ chân 0,02).
  const toe = r.rig.skeleton.bones.find((b) => b.name === 'toe_L');
  approx(toe.pos[1], 0.02, 1e-9, 'toe_L y');
});
check('93 b2: 1 chân cao hơn 30 mm -> chân đó lơ lửng, báo đúng bên', () => {
  const rig = makeRig();
  // Nâng chân phải: dời foot_R/toe_R + 0,03 (mesh giữ nguyên nên đế giày vẫn 0).
  for (const b of rig.skeleton.bones) {
    if (b.name === 'foot_R' || b.name === 'toe_R') b.pos[1] += 0.03;
  }
  const r = groundFeet(rig);
  assert.equal(r.status, 'fail');
  assert.equal(r.details.floating.length, 1);
  assert.equal(r.details.floating[0].side, 'R');
  assert.equal(r.details.floating[0].gapMm, 30);
  assert.match(r.details.floating[0].reason, /phải/);
});
check('93 b2: không chân không mesh -> throw rõ ràng', () => {
  const skeleton = { bones: [
    { name: 'hips', parent: null, pos: [0, 0.9, 0], rollDeg: 0, lengthM: 0.1 },
    { name: 'head', parent: 'hips', pos: [0, 1.5, 0], rollDeg: 0, lengthM: 0.2 },
  ] };
  assert.throws(() => groundFeet({ skeleton, pose: {}, meshes: [] }), /bàn chân/);
});

// ===========================================================================
// 3. Chuẩn hóa Scale
// ===========================================================================
check('93 b3: cao 1,62 m -> đúng 1,8 m (factor 10/9)', () => {
  const rig = makeRig({ scaleLocal: 0.9 });
  assert.equal(measureRigHeightM(rig), 1.62);
  const r = normalizeScale(rig);
  assert.equal(r.status, 'pass');
  assert.equal(r.before, 1.62);
  assert.equal(r.after, 1.8);
  approx(r.details.scaleFactor, 10 / 9, 1e-6, 'factor');
  assert.equal(measureRigHeightM(r.rig), 1.8);
});
check('93 b3: mức 1,0 m và 1,7 m đúng số', () => {
  assert.equal(normalizeScale(makeRig(), { targetHeightM: 1.0 }).after, 1.0);
  assert.equal(normalizeScale(makeRig(), { targetHeightM: 1.7 }).after, 1.7);
  assert.throws(() => normalizeScale(makeRig(), { targetHeightM: 0 }), /> 0/);
});
check('93 b3: root scale 1,5 -> chiều cao hiệu dụng 2,7 m, scale local 2/3', () => {
  const rig = makeRig({ root: { position: [0, 0, 0], rotationDeg: [0, 0, 0], scale: [1.5, 1.5, 1.5] } });
  const r = normalizeScale(rig);
  assert.equal(r.before, 2.7);
  assert.equal(r.after, 1.8);
  approx(r.details.scaleFactor, 2 / 3, 1e-6, 'factor');
  // Local còn 1,2 m; nướng scale ở bước 5 sẽ đưa về 1,8 m đúng.
  assert.equal(measureRigHeightM(r.rig), 1.2);
});

// ===========================================================================
// 4. Apply Rotation — 5. Apply Scale
// ===========================================================================
check('93 b4: rotation Rz 30° -> 0, hips xoay đúng số, pose.rotDeg giữ nguyên', () => {
  const rig = makeRig({ root: { position: [0, 0, 0], rotationDeg: [0, 0, 30], scale: [1, 1, 1] } });
  rig.pose = { upperArm_L: { rotDeg: [0, 0, 90] } };
  const r = applyRotation(rig);
  assert.equal(r.status, 'pass');
  assert.deepEqual(r.before, [0, 0, 30]);
  assert.deepEqual(r.after, [0, 0, 0]);
  const hips = r.rig.skeleton.bones.find((b) => b.name === 'hips');
  approxVec(hips.pos, [-0.46, 0.796743, 0], 1e-6, 'hips sau Rz30');
  // Tư thế giữ nguyên: pose.rotDeg không đổi.
  assert.deepEqual(r.rig.pose.upperArm_L.rotDeg, [0, 0, 90]);
  // Xoay 2 lần không đổi thêm (idempotent sau khi về 0).
  assert.equal(applyRotation(r.rig).details.rotatedPoints, 0);
});
check('93 b5: scale 1,5 -> 1, hips y 0,92 -> 1,38, lengthM ×1,5', () => {
  const rig = makeRig({ root: { position: [0, 0, 0], rotationDeg: [0, 0, 0], scale: [1.5, 1.5, 1.5] } });
  const r = applyScale(rig);
  assert.equal(r.status, 'pass');
  assert.deepEqual(r.before, [1.5, 1.5, 1.5]);
  assert.deepEqual(r.after, [1, 1, 1]);
  const hips = r.rig.skeleton.bones.find((b) => b.name === 'hips');
  approx(hips.pos[1], 1.38, 1e-9, 'hips y');
  approx(hips.lengthM, 0.24, 1e-9, 'hips lengthM');
  assert.equal(r.details.uniform, true);
});
check('93 b5: scale không đều -> ghi rõ xấp xỉ lengthM', () => {
  const rig = makeRig({ root: { position: [0, 0, 0], rotationDeg: [0, 0, 0], scale: [2, 1, 1] } });
  const r = applyScale(rig);
  assert.equal(r.details.uniform, false);
  assert.match(r.details.note, /không đều/);
  approx(r.details.lengthFactor, 4 / 3, 1e-6, 'lengthFactor');
});

// ===========================================================================
// 6. Chuẩn hóa tên Object
// ===========================================================================
check('93 b6: normalizeOneName — ký tự lạ, Left/Right, hậu tố .L/-R', () => {
  assert.equal(normalizeOneName('upperArm L!', 'L').name, 'upperArm_L');
  assert.equal(normalizeOneName('Arm.R@', 'R').name, 'Arm_R');
  assert.equal(normalizeOneName('LeftArm', 'L').name, 'Arm_L');
  assert.equal(normalizeOneName('armLeft', 'L').name, 'arm_L');
  assert.equal(normalizeOneName('Body Mesh@', 'C', 'Char_').name, 'Char_Body_Mesh');
  // Side thật thắng hậu tố cũ (đặt nhầm _R cho xương trái).
  assert.equal(normalizeOneName('leg_R', 'L').name, 'leg_L');
  // Tên rỗng sau khi loại ký tự lạ.
  const bad = normalizeOneName('!!!', 'C');
  assert.equal(bad.name, null);
  assert.match(bad.reason, /rỗng/);
});
check('93 b6: đổi tên bone + mesh, parent ref + pose key đổi theo', () => {
  const rig = makeRig();
  rig.skeleton.bones.find((b) => b.name === 'upperArm_L').name = 'upperArm L!';
  rig.skeleton.bones.find((b) => b.name === 'lowerArm_L').parent = 'upperArm L!';
  rig.meshes[0].name = 'Body Mesh@';
  rig.pose = { 'upperArm L!': { rotDeg: [0, 0, 10] } };
  const r = normalizeNames(rig, { prefix: 'Char_' });
  assert.equal(r.status, 'pass');
  const renamed = Object.fromEntries(r.details.renamed.map((x) => [x.before, x.after]));
  assert.equal(renamed['upperArm L!'], 'Char_upperArm_L');
  assert.equal(renamed['Body Mesh@'], 'Char_Body_Mesh');
  // Mọi xương đều nhận prefix -> số renamed = 21 bone + 1 mesh.
  assert.equal(r.details.renamed.length, 22);
  const lower = r.rig.skeleton.bones.find((b) => b.name === 'Char_lowerArm_L');
  assert.equal(lower.parent, 'Char_upperArm_L');
  assert.deepEqual(r.rig.pose['Char_upperArm_L'].rotDeg, [0, 0, 10]);
  assert.equal(r.rig.pose['upperArm L!'], undefined);
});
check('93 b6: trùng tên đích -> fail + lý do; tên rỗng -> fail + lý do', () => {
  const rig = makeRig();
  rig.skeleton.bones.find((b) => b.name === 'upperArm_L').name = 'Arm.L';
  rig.skeleton.bones.find((b) => b.name === 'lowerArm_L').name = 'Arm_L';
  const r = normalizeNames(rig);
  assert.equal(r.status, 'fail');
  assert.equal(r.details.failed.length, 1);
  assert.equal(r.details.failed[0].name, 'Arm.L');
  assert.match(r.details.failed[0].reason, /trùng tên/);
  const rig2 = makeRig();
  rig2.meshes[0].name = '!!!';
  const r2 = normalizeNames(rig2);
  assert.equal(r2.status, 'fail');
  assert.match(r2.details.failed[0].reason, /rỗng/);
});

// ===========================================================================
// 7. Phân tách Mesh theo bộ phận
// ===========================================================================
check('93 b7: gán đỉnh đúng bộ phận (đầu/thân/tay/chân L/R)', () => {
  const rig = makeRig();
  const byPart = assignMeshParts(rig.meshes[0], rig.skeleton);
  assert.deepEqual(Object.keys(byPart).sort(), ['arm_L', 'arm_R', 'head', 'leg_L', 'leg_R', 'torso']);
  assert.equal(byPart.head.length, 4);
  assert.equal(byPart.torso.length, 5);
  assert.equal(byPart.arm_L.length, 4);
  assert.equal(byPart.arm_R.length, 4);
  assert.equal(byPart.leg_L.length, 6);
  assert.equal(byPart.leg_R.length, 6);
  assert.equal(mapBoneToPart({ name: 'upperArm_L', side: 'L' }), 'arm_L');
  assert.equal(mapBoneToPart({ name: 'foot_R', side: 'R' }), 'leg_R');
  assert.equal(mapBoneToPart({ name: 'head', side: 'C' }), 'head');
});
check('93 b7: tách 1 mesh -> 6 mesh đúng số đỉnh/tam giác từng bộ phận', () => {
  const r = splitMeshByParts(makeRig());
  assert.equal(r.status, 'pass');
  assert.equal(r.details.needed, true);
  assert.equal(r.before, 1);
  assert.equal(r.after, 6);
  assert.deepEqual(r.rig.meshes.map((m) => m.name),
    ['Body_head', 'Body_torso', 'Body_arm_L', 'Body_arm_R', 'Body_leg_L', 'Body_leg_R']);
  const counts = Object.fromEntries(r.details.parts.map((p) => [p.part, p]));
  assert.equal(counts.head.vertices, 4);
  assert.equal(counts.head.triangles, 2);
  assert.equal(counts.torso.vertices, 5);
  assert.equal(counts.leg_L.vertices, 6);
  assert.equal(counts.leg_L.triangles, 2);
  // Tổng đỉnh giữ nguyên 29.
  assert.equal(r.rig.meshes.reduce((s, m) => s + m.positions.length, 0), 29);
});
check('93 b7: đã tách sẵn -> skipped; chỉ 1 bộ phận -> skipped', () => {
  const split = splitMeshByParts(makeRig()).rig;
  const r2 = splitMeshByParts(split);
  assert.equal(r2.status, 'skipped');
  assert.equal(r2.details.needed, false);
  assert.match(r2.details.reason, /đã tách sẵn/);
  const onePart = makeRig();
  onePart.meshes = [{ name: 'HeadOnly', positions: [[0, 1.80, 0], [-0.06, 1.72, 0], [0.06, 1.72, 0]], indices: [0, 1, 2] }];
  const r3 = splitMeshByParts(onePart);
  assert.equal(r3.status, 'skipped');
  assert.equal(r3.details.needed, false);
  assert.match(r3.details.reason, /1 bộ phận/);
});

// ===========================================================================
// 8. Giữ đúng vị trí các bộ phận
// ===========================================================================
check('93 b8: tách mesh + đổi tên xong lệch 0 mm (pass)', () => {
  const rig = makeRig();
  const afterSplit = splitMeshByParts(rig).rig;
  const afterRename = normalizeNames(afterSplit).rig;
  const r = verifyPartPositions(rig, afterRename);
  assert.equal(r.status, 'pass');
  assert.equal(r.details.maxDeviationMm, 0);
  assert.equal(r.details.redFlags.length, 0);
  assert.equal(r.details.perPart.length, 6);
  assert.ok(r.details.perPart.every((p) => p.deviationMm === 0));
  // partCentroids: 6 bộ phận, trọng tâm đầu đúng số.
  const c = partCentroids(rig);
  assert.equal(Object.keys(c).length, 6);
  approxVec(c.head.centroid, [0, 1.725, 0.015], 1e-6, 'centroid đầu');
});
check('93 b8: dời 1 đỉnh 5 mm -> fail + cờ đỏ đúng bộ phận', () => {
  const rig = makeRig();
  const moved = JSON.parse(JSON.stringify(rig));
  moved.meshes[0].positions[0][1] += 0.005; // đỉnh đầu (0,1.80,0) lên 5 mm
  const r = verifyPartPositions(rig, moved);
  assert.equal(r.status, 'fail');
  assert.ok(r.details.maxDeviationMm > 0.5, `maxDev ${r.details.maxDeviationMm}`);
  const flag = r.details.redFlags.find((f) => f.part === 'head');
  assert.ok(flag, 'có cờ đỏ head');
  approx(flag.deviationMm, 1.25, 0.01, 'lệch trọng tâm đầu (5mm/4 đỉnh)');
});

// ===========================================================================
// 9. Kiểm tra đối xứng
// ===========================================================================
check('93 b9: rig đối xứng -> pass, lệch 0 mm / 0°', () => {
  const r = checkSymmetry(makeRig());
  assert.equal(r.status, 'pass');
  assert.equal(r.after.maxPosDiffMm, 0);
  assert.equal(r.after.maxAngleDiffDeg, 0);
  assert.equal(r.details.pairs, 8);
  assert.deepEqual(r.details.deviations, []);
  assert.equal(r.details.mesh[0].symmetric, true);
  assert.equal(r.details.mesh[0].score, 1);
});
check('93 b9: lệch tay trái 10 mm -> fail, liệt kê + gợi ý mirror', () => {
  const rig = makeRig();
  rig.skeleton.bones.find((b) => b.name === 'hand_L').pos[0] += 0.01;
  const r = checkSymmetry(rig);
  assert.equal(r.status, 'fail');
  assert.equal(r.after.maxPosDiffMm, 10);
  const dev = r.details.deviations.find((d) => d.where === 'hand_L');
  assert.ok(dev, 'liệt kê hand_L');
  assert.equal(dev.posDiffMm, 10);
  assert.match(dev.suggestion, /mirror.*hand_R/);
  assert.ok(r.details.suggestions.length > 0);
});
check('93 b9: lệch mesh 2 đỉnh (10 mm) -> fail, liệt kê mesh + gợi ý mirror', () => {
  const rig = makeRig();
  // Dời cả cặp đỉnh đầu sang +X 10 mm: 2 đỉnh mất đối tác gương -> score 27/29 < 0,95.
  rig.meshes[0].positions[1][0] += 0.01;
  rig.meshes[0].positions[2][0] += 0.01;
  const r = checkSymmetry(rig);
  assert.equal(r.status, 'fail');
  assert.equal(r.details.mesh[0].symmetric, false);
  assert.ok(r.details.mesh[0].score < 0.95, `score ${r.details.mesh[0].score}`);
  const dev = r.details.deviations.find((d) => d.kind === 'mesh');
  assert.ok(dev, 'liệt kê mesh');
  assert.match(dev.suggestion, /mirror/);
  // Xương vẫn đối xứng nên không có lệch xương.
  assert.equal(r.details.deviations.filter((d) => d.kind === 'bone').length, 0);
});
check('93 b9: thiếu xương đối xứng -> unpaired + gợi ý thêm xương', () => {
  const rig = makeRig();
  rig.skeleton.bones = rig.skeleton.bones.filter((b) => b.name !== 'hand_R');
  const r = checkSymmetry(rig);
  assert.equal(r.status, 'fail');
  const dev = r.details.deviations.find((d) => d.kind === 'unpaired');
  assert.ok(dev, 'có unpaired');
  assert.equal(dev.where, 'hand_L');
  assert.match(dev.suggestion, /thêm xương đối xứng/);
});

// ===========================================================================
// 10. Bản sao dự phòng
// ===========================================================================
check('93 b10: snapshot đủ số xương/đỉnh/byte; restore lệch 0', () => {
  const rig = makeRig();
  const b = createBackup(rig);
  assert.equal(b.status, 'pass');
  assert.equal(b.details.boneCount, 21);
  assert.equal(b.details.vertexCount, 29);
  assert.equal(b.details.triangleCount, 12);
  assert.ok(b.details.bytes > 1000, `bytes ${b.details.bytes}`);
  assert.ok(b.details.snapshot, 'có snapshot');
  assert.ok(Number.isFinite(b.details.durationMs));
  // Đổi rig sau khi snapshot, restore phải về đúng snapshot.
  const mutated = JSON.parse(JSON.stringify(rig));
  mutated.skeleton.bones.find((x) => x.name === 'hips').pos = [9, 9, 9];
  mutated.pose = { upperArm_L: { rotDeg: [0, 0, 45] } };
  const restored = restoreBackup(b.details);
  assert.equal(restored.status, 'pass');
  assert.equal(restored.details.deviation.maxDevMm, 0);
  assert.equal(restored.details.deviation.maxRotDevDeg, 0);
  assert.equal(restored.details.deviation.equal, true);
  assert.deepEqual(restored.rig.skeleton.bones.find((x) => x.name === 'hips').pos, [0, 0.92, 0]);
  // Snapshot gốc không bị mutate bởi rig đã đổi.
  assert.deepEqual(b.details.snapshot.skeleton.bones.find((x) => x.name === 'hips').pos, [0, 0.92, 0]);
});
check('93 b10: measureRigDeviation đo đúng lệch 10 mm / 5°', () => {
  const a = makeRig();
  const b = JSON.parse(JSON.stringify(a));
  b.skeleton.bones.find((x) => x.name === 'hand_L').pos[0] += 0.01;
  b.pose = { upperArm_L: { rotDeg: [0, 0, 5] } };
  const d = measureRigDeviation(a, b);
  assert.equal(d.maxPosDevMm, 10);
  assert.equal(d.maxRotDevDeg, 5);
  assert.equal(d.equal, false);
  assert.equal(measureRigDeviation(a, a).equal, true);
  assert.equal(countRigSize(a).boneCount, 21);
});

// ===========================================================================
// 11. T-Pose / A-Pose
// ===========================================================================
check('93 b11: đo góc tay — nghỉ 90°, tay buông 0°', () => {
  const rig = makeRig();
  assert.equal(measureArmAngle(rig, {}, 'L').angleDeg, 90);
  assert.equal(measureArmAngle(rig, {}, 'R').angleDeg, 90);
  const down = armsDownPose();
  assert.equal(measureArmAngle(rig, down, 'L').angleDeg, 0);
  assert.equal(measureArmAngle(rig, down, 'R').angleDeg, 0);
});
check('93 b11: tay buông -> T-Pose góc ~90° (±2°), previousPose giữ pose cũ', () => {
  const rig = makeRig();
  rig.pose = armsDownPose();
  const r = setStandardPose(rig, 'T');
  assert.equal(r.status, 'pass');
  assert.equal(r.after.kind, 'T');
  approx(r.details.measured.L.angleDeg, 90, 2, 'góc tay trái T');
  approx(r.details.measured.R.angleDeg, 90, 2, 'góc tay phải T');
  approx(r.details.measured.L.upperArmRzDeg, 0, 0.5, 'rz trái T');
  assert.deepEqual(r.details.previousPose, armsDownPose());
  // Quay lại pose cũ: đúng pose buông tay.
  const back = restorePose(r.rig, r.details.previousPose);
  assert.equal(back.status, 'pass');
  assert.deepEqual(back.rig.pose, armsDownPose());
  assert.equal(back.details.maxDiffDeg, 0);
});
check('93 b11: tay buông -> A-Pose góc ~45° (±2°), rz ±45°', () => {
  const rig = makeRig();
  rig.pose = armsDownPose();
  const r = setStandardPose(rig, 'A');
  assert.equal(r.status, 'pass');
  approx(r.details.measured.L.angleDeg, 45, 2, 'góc tay trái A');
  approx(r.details.measured.R.angleDeg, 45, 2, 'góc tay phải A');
  approx(r.details.measured.L.upperArmRzDeg, 45, 0.5, 'rz trái A');
  approx(r.details.measured.R.upperArmRzDeg, -45, 0.5, 'rz phải A');
});
check('93 b11: kind sai -> throw; thiếu xương tay -> fail có lý do', () => {
  assert.throws(() => setStandardPose(makeRig(), 'X'), /'T' hoặc 'A'/);
  const rig = makeRig();
  rig.skeleton.bones = rig.skeleton.bones.filter((b) => !b.name.startsWith('upperArm'));
  const r = setStandardPose(rig, 'T');
  assert.equal(r.status, 'fail');
  assert.equal(r.details.failed.length, 2);
  assert.match(r.details.failed[0].reason, /thiếu xương tay/);
});

// ===========================================================================
// 12. Lưu phiên bản + runAll
// ===========================================================================
check('93 b12: saveCharacterPrepared — đủ 11 bước, JSON được, gắn được vào project', () => {
  const rig = makeRig();
  const steps = [
    setRootPosition(rig), groundFeet(rig), normalizeScale(rig),
  ].map((s, i) => ({ ...s, id: CHARACTER_PREPARED_STEPS[i].id, name: CHARACTER_PREPARED_STEPS[i].name }));
  const r = saveCharacterPrepared(rig, steps);
  assert.equal(r.status, 'pass');
  const v = r.details.version;
  assert.equal(v.version, 'Character_Prepared');
  assert.equal(v.name, 'Character_Prepared');
  assert.equal(v.summary.total, 3);
  assert.equal(v.summary.pass, 3);
  assert.equal(v.summary.fail, 0);
  assert.equal(v.measurements.heightM, 1.8);
  assert.equal(v.measurements.boneCount, 21);
  const json = JSON.stringify(v);
  assert.equal(JSON.parse(json).version, 'Character_Prepared');
  assert.ok(r.details.bytes > 0);
  // Gắn vào project đúng hình dạng module 38.
  const project = { id: 'proj1', name: 'p', assets: { characters: [] }, history: [] };
  const out = attachCharacterPreparedToProject(project, v);
  assert.equal(out.assets.characters.length, 1);
  assert.equal(out.assets.characters[0].version, 'Character_Prepared');
  assert.equal(project.assets.characters.length, 0, 'project gốc không bị mutate');
  assert.throws(() => attachCharacterPreparedToProject({ assets: {} }, v), /assets\.characters/);
});
check('93 runAll: rig đầy đủ -> 12/12 pass, 100%, version Character_Prepared', () => {
  const rig = makeRig({
    floatY: 0.05,
    root: { position: [0.3, 0.1, -0.2], rotationDeg: [0, 0, 0], scale: [1.5, 1.5, 1.5] },
  });
  rig.pose = armsDownPose();
  const progress = [];
  const r = runAllPreparedSteps(rig, { onProgress: (p) => progress.push(p) });
  assert.equal(r.ok, true);
  assert.equal(r.done, 12);
  assert.equal(r.total, 12);
  assert.equal(r.percent, 100);
  assert.equal(r.failedStep, null);
  assert.ok(r.steps.every((s) => s.status === 'pass'), `có bước không pass: ${r.steps.filter((s) => s.status !== 'pass').map((s) => s.id).join(',')}`);
  assert.deepEqual(progress.map((p) => p.percent), [8, 17, 25, 33, 42, 50, 58, 67, 75, 83, 92, 100]);
  assert.equal(progress[11].stepId, 'save-version');
  // Trạng thái cuối: root về gốc, scale 1, cao 1,8 m, chân chạm đất, 6 mesh, T-pose.
  assert.deepEqual(r.rig.root.position, [0, 0, 0]);
  assert.deepEqual(r.rig.root.scale, [1, 1, 1]);
  assert.equal(measureRigHeightM(r.rig), 1.8);
  assert.equal(r.rig.meshes.length, 6);
  const tStep = r.steps.find((s) => s.id === 'standard-pose');
  approx(tStep.details.measured.L.angleDeg, 90, 2, 'T-pose sau runAll');
  // Version: đủ 11 bước trước + rig.
  assert.equal(r.version.version, 'Character_Prepared');
  assert.equal(r.version.summary.pass, 11);
  assert.equal(r.version.steps.length, 11);
  // Backup bước 10 có snapshot khôi phục được.
  assert.ok(r.backup.details.snapshot, 'backup có snapshot');
  assert.equal(restoreBackup(r.backup.details).status, 'pass');
  // Input gốc không bị mutate.
  assert.equal(rig.root.position[0], 0.3);
  assert.equal(rig.meshes.length, 1);
});
check('93 runAll: rig không chân không mesh -> dừng đúng bước 2, báo lý do', () => {
  const skeleton = { bones: [
    { name: 'hips', parent: null, pos: [0, 0.9, 0], rollDeg: 0, lengthM: 0.1 },
    { name: 'head', parent: 'hips', pos: [0, 1.5, 0], rollDeg: 0, lengthM: 0.2 },
  ] };
  const progress = [];
  const r = runAllPreparedSteps({ skeleton, pose: {}, meshes: [] }, { onProgress: (p) => progress.push(p) });
  assert.equal(r.ok, false);
  assert.equal(r.done, 2);
  assert.equal(r.percent, 17);
  assert.equal(r.steps[0].id, 'root-position');
  assert.equal(r.steps[0].status, 'pass');
  assert.equal(r.failedStep.id, 'ground-feet');
  assert.match(r.failedStep.reason, /bàn chân/);
  assert.equal(r.version, null);
  assert.deepEqual(progress.map((p) => p.stepId), ['root-position', 'ground-feet']);
});
check('93 runAll: rig xoay nghiêng Rz 30° -> dừng ở bước 9 đối xứng', () => {
  const rig = makeRig({
    root: { position: [0, 0, 0], rotationDeg: [0, 0, 30], scale: [1, 1, 1] },
  });
  const r = runAllPreparedSteps(rig);
  assert.equal(r.ok, false);
  assert.equal(r.failedStep.id, 'check-symmetry');
  assert.equal(r.done, 9);
  assert.equal(r.percent, 75);
});
check('93 runAll: continueOnFail=true chạy hết dù bước 9 fail', () => {
  const rig = makeRig({
    root: { position: [0, 0, 0], rotationDeg: [0, 0, 30], scale: [1, 1, 1] },
  });
  const r = runAllPreparedSteps(rig, { continueOnFail: true });
  assert.equal(r.done, 12);
  assert.equal(r.percent, 100);
  assert.ok(r.failedStep !== null, 'vẫn ghi bước lỗi đầu tiên');
  assert.equal(r.failedStep.id, 'check-symmetry');
  assert.ok(r.version !== null, 'vẫn lưu version (summary có fail)');
  assert.equal(r.version.summary.fail, 1);
});

console.log('');
console.log(`${pass} passed, ${fail} failed`);
if (fail) { console.log(`FAILURES: ${failures.join(', ')}`); process.exit(1); }
