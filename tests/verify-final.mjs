// Final integration verification (coordinator) — Node, no browser, no THREE.
// For each body plan: build 1 representative clip, validate with 20-validate-deform,
// report wrist/foot travel + flags. Exit 1 if any plan FAILs validation.
import { PROFILE as HUMAN } from '../js/riga2/03-profiles-human.js';
import { PROFILE as QUAD } from '../js/riga2/04-profiles-quadruped.js';
import { PROFILE as MONSTER } from '../js/riga2/05-profiles-monster.js';
import { CHIBI_PROFILE, REPTILE_PROFILE, SPIDER_PROFILE } from '../js/riga2/06-profiles-nonhuman.js';
import { buildWalkClip } from '../js/riga2/13-clip-idle-walk-run.js';
import { buildAttackClip } from '../js/riga2/14-clip-attack.js';
import { buildSlamClip } from '../js/riga2/15-clip-monster.js';
import { buildGallopClip } from '../js/riga2/16-clip-quadruped.js';
import { buildWaddleClip, buildSpiderWalkClip, buildReptileSlitherClip } from '../js/riga2/17-clip-nonhuman.js';
import { validateClip, validateProfileRig } from '../js/riga2/20-validate-deform.js';
import { solveTwoBone } from '../js/riga2/09-ik-solver.js';
import { ikToFk, fkToIk } from '../js/riga2/10-ikfk-blend.js';

let pass = 0, fail = 0;
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  cond ? pass++ : fail++;
}

const plans = [
  ['human', HUMAN, () => buildWalkClip(HUMAN)],
  ['human-attack', HUMAN, () => buildAttackClip(HUMAN)],
  ['quadruped-gallop', QUAD, () => buildGallopClip(QUAD)],
  ['monster-slam', MONSTER, () => buildSlamClip(MONSTER)],
  ['chibi-waddle', CHIBI_PROFILE, () => buildWaddleClip(CHIBI_PROFILE)],
  ['reptile-slither', REPTILE_PROFILE, () => buildReptileSlitherClip(REPTILE_PROFILE)],
  ['spider-walk', SPIDER_PROFILE, () => buildSpiderWalkClip(SPIDER_PROFILE)],
];
for (const [name, profile, build] of plans) {
  const rig = validateProfileRig(profile);
  check(`${name}: profile rig valid`, rig.ok, `${profile.bones.length} bones, ${rig.errors.length} errors`);
  const clip = build();
  const v = validateClip(clip, profile);
  console.log(`  ${name}: clip=${clip.name} dur=${clip.duration}s tracks=${Object.keys(clip.tracks).length} ok=${v.ok} wristTravel=${(v.wristTravelM ?? -1).toFixed(4)}m footTravel=${(v.footTravelM ?? -1).toFixed(4)}m flags=${v.flags.length} ${v.flags.slice(0, 3).map((f) => `${f.kind}:${f.bone}@${f.frame}=${typeof f.value === 'number' ? f.value.toFixed(1) : f.value}`).join(', ')}`);
  check(`${name}: validateClip ok`, v.ok === true, `flags=${v.flags.length}`);
  check(`${name}: wrist/foot travel > 0`, (v.wristTravelM || 0) > 0.01 || (v.footTravelM || 0) > 0.01,
    `wrist=${(v.wristTravelM ?? 0).toFixed(3)} foot=${(v.footTravelM ?? 0).toFixed(3)}`);
}

// IK snap cross-check on human arm chain (independent of group B's own test)
// Target trong tầm với: dist từ root [0,1.5,0] tới [-0.4,1.3,0.2] = 0.49m < 0.7m (lenA+lenB).
const ik = solveTwoBone([0, 1.5, 0], [-0.3, 1.2, 0], [-0.5, 0.9, 0], [-0.4, 1.3, 0.2], [-0.3, 1.5, -0.3], 0.35, 0.35);
check('ik: two-bone reaches target', (() => {
  const d = Math.hypot(ik.endPos[0] + 0.4, ik.endPos[1] - 1.3, ik.endPos[2] - 0.2);
  return d < 0.001;
})(), `err=${Math.hypot(ik.endPos[0] + 0.4, ik.endPos[1] - 1.3, ik.endPos[2] - 0.2).toFixed(5)}m elbow=${ik.elbowAngleDeg.toFixed(1)}° reachable=${ik.reachable}`);
const fkPose = { upperArm_L: { rotDeg: [0, 0, -80], pos: [0, 0, 0] }, lowerArm_L: { rotDeg: [0, 0, -20], pos: [0, 0, 0] } };
const chain = { root: 'upperArm_L', mid: 'lowerArm_L', end: 'hand_L', rootPos: [0, 1.5, 0], lengths: [0.3, 0.3] };
const snap = ikToFk(chain, [-0.5, 1.2, 0.2], [0, 1.5, -0.3], [0.3, 0.3]);
check('ikfk: ikToFk returns pose', !!snap.pose && typeof snap.maxDeviationDeg === 'number', `maxDev=${snap.maxDeviationDeg.toFixed(3)}°`);

console.log(`\nFINAL VERIFY: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
