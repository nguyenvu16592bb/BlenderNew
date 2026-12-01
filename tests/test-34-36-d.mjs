// tests/test-34-36-d.mjs — Test nhóm D vòng RIGA 2.1 (module 34/35/36).
// Node, không browser, không three. Chạy: node tests/test-34-36-d.mjs
// In từng test PASS/FAIL + tổng "N passed, M failed". Exit 1 khi có FAIL.
//
// Kiểm:
//  1. Creature profile validate ok (dragon có wing bones, spider 8 chân,
//     robot hinge limit).
//  2. Weapon clip validate (clip thuần đúng schema, loop đúng).
//  3. Socket switch (đổi socket giữ nguyên offset).
//  4. Secondary motion (đuôi trễ pha >= 1 frame, maxDev clip gốc < 5°).
//  5. Spring (dao động tắt dần theo damping).
import { PROFILE as HUMAN } from '../js/riga2/03-profiles-human.js';
import { PROFILE as QUAD } from '../js/riga2/04-profiles-quadruped.js';
import {
  buildCreatureProfile, listCreatureKinds, validateCreatureProfile,
  validateAllCreatureProfiles, legChains, wingChains, tailBones,
  checkJointLimit, buildCreatureWalkClip, buildCreatureGallopClip,
  buildFlapClip, buildSlitherClip, buildTakeoffClip, buildLandingClip,
  buildMotorSpinClip, solveDynamicChain, solveSplineIk,
} from '../js/riga2/34-creature-rigs.js';
import {
  listSockets, getSocket, validateSocket, validateAllSockets,
  listWeapons, getWeapon, buildWeaponRig, buildAttachment,
  validateAttachment, switchSocket, validateWeaponClip, CLIPS as WEAPON_CLIPS,
  buildPropRig, listPropKinds, switchPropParent, buildMountAttachment,
} from '../js/riga2/35-weapon-prop.js';
import {
  listHairPresets, buildHairRig, listClothKinds, buildClothRig,
  createSpringState, springStep, simulateSpring1D, simulateWind,
  clampToSphere, jiggleOffset, simulateSecondaryMotion,
  bakeSecondaryMotion, measurePhaseLag, measureClipDeviation,
} from '../js/riga2/36-secondary-motion.js';
import { buildWalkQuadrupedClip } from '../js/riga2/16-clip-quadruped.js';

let pass = 0;
let fail = 0;
const results = [];
function check(name, cond, detail = '') {
  if (cond) { pass += 1; results.push(`PASS ${name}${detail ? ` — ${detail}` : ''}`); }
  else { fail += 1; results.push(`FAIL ${name}${detail ? ` — ${detail}` : ''}`); }
}
function throws(name, fn, detail = '') {
  let ok = false;
  try { fn(); } catch { ok = true; }
  check(name, ok, detail);
}

// ================= 34: creature profiles =================
const all34 = validateAllCreatureProfiles();
check('34: validateAllCreatureProfiles ok (7 kind)',
  all34.ok === true && Object.keys(all34.results).length === 7,
  `kinds=${listCreatureKinds().join(',')}`);
check('34: listCreatureKinds đủ 7 kind',
  JSON.stringify(listCreatureKinds()) === JSON.stringify(['quadruped', 'dragon', 'snake', 'tentacle', 'robot', 'bird', 'spider8']));
throws('34: buildCreatureProfile kind lạ -> throw', () => buildCreatureProfile('nope'));

const dragon = buildCreatureProfile('dragon');
const dragonNames = new Set(dragon.bones.map((b) => b.name));
check('34: dragon có wing bones (arm/fore/finger/membrane)',
  ['wingArm_L', 'wingFore_L', 'wingFinger_L_1', 'wingFinger_L_3', 'wingMembrane_L_1', 'wingMembrane_L_3', 'wingArm_R', 'wingFinger_R_1'].every((n) => dragonNames.has(n)),
  `bones=${dragon.bones.length}`);
check('34: dragon có flightRoot + horn + tail 4 đốt',
  dragonNames.has('flightRoot') && dragonNames.has('horn_L') && dragonNames.has('horn_R')
  && ['tail_1', 'tail_2', 'tail_3', 'tail_4'].every((n) => dragonNames.has(n)));
check('34: dragon wingChains = 2 (L/R)',
  wingChains(dragon).length === 2 && wingChains(dragon).every((w) => w.arm && w.fore && w.tip),
  `wings=${JSON.stringify(wingChains(dragon).map((w) => w.suffix))}`);
check('34: dragon validate ok', validateCreatureProfile(dragon).ok === true);
check('34: dragon legChains = 4', legChains(dragon).length === 4);
check('34: dragon tailBones = 4', tailBones(dragon).length === 4);

const spider8 = buildCreatureProfile('spider8');
check('34: spider8 legCount = 8', spider8.legCount === 8, `legCount=${spider8.legCount}`);
check('34: spider8 legChains = 8 (FL/FR/FML/FMR/BML/BMR/BL/BR)',
  legChains(spider8).length === 8,
  `chains=${legChains(spider8).map((c) => c.suffix).join(',')}`);
check('34: spider8 bones = 27 (3 thân + 8 chân x 3)',
  spider8.bones.length === 27, `bones=${spider8.bones.length}`);
check('34: spider8 validate ok', validateCreatureProfile(spider8).ok === true);

const robot = buildCreatureProfile('robot');
check('34: robot có joints hinge/ball/slider',
  robot.joints.elbow_L.type === 'hinge' && robot.joints.shoulder_L.type === 'ball'
  && robot.joints.hipSlider_L.type === 'slider',
  `joints=${Object.keys(robot.joints).length}`);
check('34: robot có piston/gear/wheel/suspension',
  ['piston_L', 'gear_L', 'wheel_L', 'suspension_L', 'finger_L_1', 'thumb_L_1'].every((n) => robot.bones.some((b) => b.name === n)));
const limOk = checkJointLimit(robot, 'lowerArm_L', 100);
const limBad = checkJointLimit(robot, 'lowerArm_L', 160);
check('34: robot hinge limit — khuỷu 100° trong giới hạn, 160° ngoài',
  limOk.within === true && limOk.minDeg === 0 && limOk.maxDeg === 145
  && limBad.within === false,
  `100°: within=${limOk.within}, 160°: within=${limBad.within} (0..145°)`);
check('34: robot validate ok', validateCreatureProfile(robot).ok === true);

const quadExt = buildCreatureProfile('quadruped');
check('34: quadruped-ext có paw/toe/claw + tailRoot',
  ['frontFoot_L', 'frontToe_L', 'frontClaw_L', 'hindToe_R', 'hindClaw_R', 'tailRoot'].every((n) => quadExt.bones.some((b) => b.name === n)),
  `bones=${quadExt.bones.length}`);
const bird = buildCreatureProfile('bird');
check('34: bird có beak + feather + tailFeather',
  ['beakUpper', 'beakLower', 'feather_L_1', 'tailFeather_1', 'wingTip_L'].every((n) => bird.bones.some((b) => b.name === n)));
const snake = buildCreatureProfile('snake');
check('34: snake có body_1..8 + tail 4 đốt',
  tailBones(snake).length === 4 && snake.bones.filter((b) => /^body_\d+$/.test(b.name)).length === 8);

// ================= 34: creature clips (loop đúng) =================
function loopErrorDeg(clip) {
  let max = 0;
  for (const tr of Object.values(clip.tracks)) {
    const a = tr.rotationsDeg[0];
    const b = tr.rotationsDeg[tr.rotationsDeg.length - 1];
    for (let k = 0; k < 3; k++) max = Math.max(max, Math.abs(b[k] - a[k]));
  }
  return max;
}
const walkQ = buildCreatureWalkClip(QUAD);
check('34: creature Walk loop < 2°', loopErrorDeg(walkQ) < 2, `err=${loopErrorDeg(walkQ).toFixed(3)}°`);
check('34: creature Walk có track 4 chân', legChains(QUAD).every((c) => walkQ.tracks[c.upper]),
  `tracks=${Object.keys(walkQ.tracks).length}`);
const gallopQ = buildCreatureGallopClip(QUAD);
check('34: creature Gallop loop < 2°', loopErrorDeg(gallopQ) < 2, `err=${loopErrorDeg(gallopQ).toFixed(3)}°`);
const flapD = buildFlapClip(dragon);
check('34: Flap dragon loop < 2° + có track cánh', loopErrorDeg(flapD) < 2 && !!flapD.tracks.wingArm_L && !!flapD.tracks.wingArm_R,
  `err=${loopErrorDeg(flapD).toFixed(3)}°`);
const flapB = buildFlapClip(bird);
check('34: Flap bird loop < 2°', loopErrorDeg(flapB) < 2, `err=${loopErrorDeg(flapB).toFixed(3)}°`);
const slither = buildSlitherClip(snake);
check('34: Slither loop < 2° + đủ 8 đốt thân', loopErrorDeg(slither) < 2 && snake.bones.filter((b) => /^body_\d+$/.test(b.name)).every((b) => slither.tracks[b.name]),
  `err=${loopErrorDeg(slither).toFixed(3)}°`);
const takeoff = buildTakeoffClip(dragon);
const landing = buildLandingClip(dragon);
check('34: Takeoff/Landing 1 lần, hips bay lên +0.8 m rồi về',
  takeoff.tracks.hips.positions[takeoff.tracks.hips.positions.length - 1][1] > takeoff.tracks.hips.positions[0][1] + 0.5
  && Math.abs(landing.tracks.hips.positions[landing.tracks.hips.positions.length - 1][1] - landing.tracks.hips.positions[0][1] + 0.8) < 0.05,
  `takeoff end y=${takeoff.tracks.hips.positions[takeoff.tracks.hips.positions.length - 1][1].toFixed(2)}`);
const motor = buildMotorSpinClip(robot);
check('34: MotorSpin gear quay 0→360° + piston có positions',
  Math.abs(motor.tracks.gear_L.rotationsDeg[motor.tracks.gear_L.rotationsDeg.length - 1][2] - 360) < 0.01
  && !!motor.tracks.piston_L.positions,
  `gear end=${motor.tracks.gear_L.rotationsDeg[motor.tracks.gear_L.rotationsDeg.length - 1][2]}°`);

// ================= 34: dynamic chain solver =================
const fab = solveDynamicChain([[0, 0, 0], [0, 0.3, 0], [0, 0.6, 0], [0, 0.9, 0]], [0.5, 0.5, 0], [0.3, 0.3, 0.3]);
check('34: solveDynamicChain tới được target (err < 1 mm)',
  fab.reached === true && fab.maxErrorM < 0.001, `err=${fab.maxErrorM.toFixed(5)}m iters=${fab.iterations}`);
const fabFar = solveDynamicChain([[0, 0, 0], [0, 0.3, 0]], [5, 0, 0], [0.3]);
check('34: solveDynamicChain ngoài tầm -> duỗi thẳng, reached=false',
  fabFar.reached === false && Math.abs(fabFar.points[1][0] - 0.3) < 1e-9,
  `end=${JSON.stringify(fabFar.points[1])}`);
const spl = solveSplineIk([0.3, 0.3, 0.3], [[0, 0, 0], [0, 0.3, 0.1], [0, 0.6, 0], [0, 0.9, -0.1]]);
check('34: solveSplineIk trả 4 điểm, đốt dài ~0.3 m',
  spl.points.length === 4
  && spl.points.slice(1).every((p, i) => Math.abs(Math.hypot(p[0] - spl.points[i][0], p[1] - spl.points[i][1], p[2] - spl.points[i][2]) - 0.3) < 0.02),
  `totalLen=${spl.totalLengthM.toFixed(3)}m`);

// ================= 35: sockets =================
const allSockets = validateAllSockets();
check('35: validateAllSockets ok (10 socket)', allSockets.ok === true && listSockets().length === 10,
  `sockets=${listSockets().join(',')}`);
check('35: socket hand_R đúng bone + offset', (() => {
  const s = getSocket('hand_R');
  return s.bone === 'hand_R' && JSON.stringify(s.offset) === JSON.stringify([0, 0, 0.06]);
})());
check('35: socket back gắn chest, hip gắn hips, head gắn head',
  getSocket('back').bone === 'chest' && getSocket('hip_R').bone === 'hips' && getSocket('head').bone === 'head');
throws('35: getSocket id lạ -> throw', () => getSocket('nope'));

// ================= 35: weapons =================
check('35: listWeapons đủ 15 loại', listWeapons().length === 15, `weapons=${listWeapons().join(',')}`);
const rig = buildWeaponRig('greatsword');
check('35: greatsword rig — 2 tay, dài 1.6 m, grip hand_R',
  rig.twoHanded === true && rig.lengthM === 1.6 && rig.gripBone === 'hand_R' && rig.weaponBone === 'weaponBone',
  `len=${rig.lengthM}m`);
check('35: bow grip tay trái, dualSword có offHand',
  getWeapon('bow').gripBone === 'hand_L' && getWeapon('dualSword').dual === true
  && getWeapon('dualSword').offHandBone === 'hand_L');
check('35: whip/chain là vũ khí mềm', getWeapon('whip').flexible === true && getWeapon('chain').flexible === true);
throws('35: getWeapon id lạ -> throw', () => getWeapon('nope'));

// ================= 35: socket switch giữ offset =================
const att = buildAttachment('sword', 'hand_R');
const attBack = switchSocket(att, 'back');
check('35: switchSocket hand_R -> back: bone đổi, offset GIỮ NGUYÊN',
  attBack.bone === 'chest' && attBack.socket === 'back'
  && JSON.stringify(attBack.offset) === JSON.stringify(att.offset)
  && JSON.stringify(attBack.rotDeg) === JSON.stringify(att.rotDeg),
  `offset=${JSON.stringify(attBack.offset)} bone=${attBack.bone}`);
check('35: switchSocket không mutate attachment gốc',
  att.socket === 'hand_R' && att.bone === 'hand_R');
check('35: validateAttachment sau switch ok', validateAttachment(attBack).ok === true);
const attCustom = buildAttachment('spear', 'hip_R', { offset: [0.1, 0.2, 0.3], rotDeg: [10, 20, 30] });
const attCustom2 = switchSocket(attCustom, 'shoulder_L');
check('35: switchSocket giữ offset/rotDeg tùy chỉnh',
  JSON.stringify(attCustom2.offset) === JSON.stringify([0.1, 0.2, 0.3])
  && JSON.stringify(attCustom2.rotDeg) === JSON.stringify([10, 20, 30])
  && attCustom2.bone === 'shoulder_L');
throws('35: switchSocket sang socket lạ -> throw', () => switchSocket(att, 'nope'));
const badAtt = { ...att, bone: 'foot_L' };
check('35: validateAttachment phát hiện bone không khớp socket',
  validateAttachment(badAtt).ok === false);

// ================= 35: weapon clips =================
for (const name of Object.keys(WEAPON_CLIPS)) {
  const clip = WEAPON_CLIPS[name](HUMAN);
  const v = validateWeaponClip(clip, HUMAN);
  check(`35: weapon clip ${name} validate ok`, v.ok === true,
    `dur=${clip.duration}s loop=${clip.loop} tracks=${Object.keys(clip.tracks).length} ${v.errors.join(';')}`);
}
const grip = WEAPON_CLIPS.TwoHandGrip(HUMAN);
check('35: TwoHandGrip loop < 2°', loopErrorDeg(grip) < 2, `err=${loopErrorDeg(grip).toFixed(3)}°`);
const spin = WEAPON_CLIPS.SwordSpin(HUMAN);
check('35: SwordSpin xoay hips 360° (1 lần, loop=false)',
  spin.loop === false && Math.abs(spin.tracks.hips.rotationsDeg[spin.tracks.hips.rotationsDeg.length - 1][1] - 360) < 0.01,
  `hips end ry=${spin.tracks.hips.rotationsDeg[spin.tracks.hips.rotationsDeg.length - 1][1]}°`);
const badClip = { ...WEAPON_CLIPS.SwordSlash(HUMAN), procedural: false };
check('35: validateWeaponClip phát hiện clip không procedural',
  validateWeaponClip(badClip, HUMAN).ok === false);

// ================= 35: prop rigs + mount =================
check('35: listPropKinds đủ 8 loại', listPropKinds().length === 8, `props=${listPropKinds().join(',')}`);
const door = buildPropRig('door');
check('35: door rig — pivot + hinge 0..100°',
  JSON.stringify(door.pivot) === JSON.stringify([0, 0, 0]) && door.constraint === 'hinge' && door.maxDeg === 100);
const rope = buildPropRig('rope', { segments: 12 });
check('35: rope rig 12 đốt, follow=true', rope.segments === 12 && rope.follow === true);
const doorWall = switchPropParent(door, 'wall_A');
check('35: switchPropParent đổi parent, không mutate gốc',
  doorWall.parent === 'wall_A' && door.parent === null);
const mount = buildMountAttachment();
check('35: mount attachment — saddle back + rider hips',
  mount.kind === 'mount' && mount.saddleSocket === 'back' && mount.riderSocket === 'hips'
  && mount.prop.kind === 'horseSaddle');
const ride = WEAPON_CLIPS.Ride(HUMAN);
check('35: Ride clip loop < 2° + chân dạng cưỡi',
  loopErrorDeg(ride) < 2 && !!ride.tracks.upperLeg_L && !!ride.tracks.upperLeg_R,
  `err=${loopErrorDeg(ride).toFixed(3)}°`);

// ================= 36: hair / cloth rigs =================
check('36: listHairPresets đủ 5', listHairPresets().length === 5, `presets=${listHairPresets().join(',')}`);
const hair = buildHairRig(HUMAN, 'long');
check('36: hair long — 8 strand x 6 đốt, root hairRoot (con head)',
  hair.strands.length === 8 && hair.strands[0].bones.length === 6
  && hair.root === 'hairRoot' && hair.rootParent === 'head'
  && hair.strands[0].bones[0] === 'hair_1_1',
  `bones=${hair.strands[0].bones.join(',')}`);
check('36: hair weight giảm dần gốc -> ngọn',
  hair.strands[0].weight.hair_1_1 > hair.strands[0].weight.hair_1_6,
  `w1=${hair.strands[0].weight.hair_1_1} w6=${hair.strands[0].weight.hair_1_6}`);
check('36: hair collision hình cầu đầu r=0.16 m',
  hair.collision.radiusM === 0.16 && hair.collision.center.length === 3);
throws('36: buildHairRig preset lạ -> throw', () => buildHairRig(HUMAN, 'nope'));
check('36: listClothKinds đủ 9', listClothKinds().length === 9, `kinds=${listClothKinds().join(',')}`);
const cape = buildClothRig('cape');
check('36: cape — 3 chain x 5 đốt, follow hips, collision sàn y=0',
  cape.chains.length === 3 && cape.chains[0].bones.length === 5
  && cape.follow.bone === 'hips' && cape.collision.floorY === 0,
  `bone0=${cape.chains[0].bones[0]}`);
const scarf = buildClothRig('scarf');
check('36: scarf — 1 chain x 6 đốt', scarf.chains.length === 1 && scarf.chains[0].bones.length === 6);
throws('36: buildClothRig kind lạ -> throw', () => buildClothRig('nope'));

// ================= 36: spring =================
const spring = simulateSpring1D({ x0: 10, v0: 0, target: 0, stiffness: 25, damping: 3, dt: 1 / 60, steps: 240 });
check('36: spring tắt dần — peak nửa sau < 20% peak nửa đầu',
  spring.decayRatio < 0.2, `ratio=${spring.decayRatio.toFixed(3)} peak1=${spring.peakFirstHalf.toFixed(2)} peak2=${spring.peakSecondHalf.toFixed(2)}`);
const springNoDamp = simulateSpring1D({ x0: 10, v0: 0, target: 0, stiffness: 25, damping: 0, dt: 1 / 60, steps: 240 });
check('36: spring không damping — dao động KHÔNG tắt (ratio ~1)',
  Math.abs(springNoDamp.decayRatio - 1) < 0.05, `ratio=${springNoDamp.decayRatio.toFixed(3)}`);
const s1 = createSpringState(5, 0);
const s2 = springStep(s1, 0, 25, 3, 1 / 60);
check('36: springStep không mutate state cũ + kéo về target',
  s1.x === 5 && s2.x < 5 && Number.isFinite(s2.v),
  `x: ${s1.x} -> ${s2.x.toFixed(4)}`);
check('36: jiggle tắt dần theo thời gian',
  Math.abs(jiggleOffset(1 / 12, { strength: 10, frequency: 3, damping: 2 })) > Math.abs(jiggleOffset(25 / 12, { strength: 10, frequency: 3, damping: 2 })),
  `t=1/12: ${jiggleOffset(1 / 12, { strength: 10, frequency: 3, damping: 2 }).toFixed(2)}, t=25/12: ${jiggleOffset(25 / 12, { strength: 10, frequency: 3, damping: 2 }).toFixed(2)}`);
const wind = simulateWind(90, 0.5);
check('36: wind 90°/0.5 — hướng +X, lệch 15°',
  wind.dir[0] === 1 && wind.dir[2] === 0 && wind.deflectDeg === 15,
  `dir=${JSON.stringify(wind.dir)} deflect=${wind.deflectDeg}°`);
const clamped = clampToSphere([0, 0.5, 0], [0, 0, 0], 0.16);
check('36: clampToSphere kẹp điểm ngoài cầu về bán kính',
  clamped.clamped === true && Math.abs(Math.hypot(...clamped.point) - 0.16) < 1e-9,
  `point=${JSON.stringify(clamped.point)} excess=${clamped.excessM}m`);
check('36: clampToSphere điểm trong cầu không đổi',
  clampToSphere([0, 0.1, 0], [0, 0, 0], 0.16).clamped === false);

// ================= 36: secondary motion =================
const walk = buildWalkQuadrupedClip(QUAD);
const sec = simulateSecondaryMotion(walk, QUAD, { stiffness: 25, damping: 3 });
check('36: secondary motion — đuôi trễ pha sau hông >= 1 frame',
  (() => {
    const lag = measurePhaseLag(sec.clip, 'hips', 'tail_3');
    return lag.lagFrames >= 1;
  })(),
  `lag=${JSON.stringify(measurePhaseLag(sec.clip, 'hips', 'tail_3'))}`);
check('36: secondary motion — trễ pha tăng dần dọc đuôi (tail_1 < tail_3)',
  (() => {
    const l1 = measurePhaseLag(sec.clip, 'hips', 'tail_1').lagFrames;
    const l3 = measurePhaseLag(sec.clip, 'hips', 'tail_3').lagFrames;
    return l3 >= l1 && l1 >= 1;
  })(),
  `tail_1=${measurePhaseLag(sec.clip, 'hips', 'tail_1').lagFrames}f tail_3=${measurePhaseLag(sec.clip, 'hips', 'tail_3').lagFrames}f`);
check('36: secondary motion — maxDev clip gốc < 5° (xương chính không đổi)',
  (() => {
    const dev = measureClipDeviation(walk, sec.clip);
    return dev.maxDevDeg < 5;
  })(),
  `maxDev=${measureClipDeviation(walk, sec.clip).maxDevDeg}° bone=${measureClipDeviation(walk, sec.clip).bone}`);
check('36: secondary motion — không mutate clip gốc',
  walk.tracks.tail_1 === undefined && sec.clip.tracks.tail_1 !== undefined);
check('36: secondary motion — clip lặp vẫn loop < 2°',
  loopErrorDeg(sec.clip) < 2, `err=${loopErrorDeg(sec.clip).toFixed(3)}°`);
const secHair = simulateSecondaryMotion(walk, QUAD, {
  stiffness: 25, damping: 3,
  wind: { directionDeg: 90, strength: 0.5 },
  chains: { hair: hair.strands.map((s) => s.bones), cloth: cape.chains.map((c) => c.bones) },
});
check('36: secondary motion với hair+cloth — 66 xương phụ, có gió',
  secHair.report.secondaryBones === 3 + 8 * 6 + 3 * 5 && secHair.report.wind.deflectDeg === 15,
  `bones=${secHair.report.secondaryBones} maxSecondary=${secHair.maxSecondaryDeg}°`);
const baked = bakeSecondaryMotion(walk, QUAD, { stiffness: 25, damping: 3 });
check('36: bakeSecondaryMotion trả clip thuần có track đuôi',
  baked.procedural === true && !!baked.tracks.tail_3 && !!baked.tracks.tail_1);

console.log(results.join('\n'));
console.log(`\nTEST 34-36-D: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
