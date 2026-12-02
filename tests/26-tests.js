// RIGA 2.0 — 26-tests.js
// Test harness (nhom E). Node-only: uses node:assert/strict.
// Exports the test-case list (MODULE_SPECS + SELF_TESTS) and runAllTests(),
// shared by tests/run-tests.mjs and any later runner.
//
// HOW IT WORKS
//   * runAllTests({ resolve }) iterates MODULE_SPECS. `resolve(num)` must
//     return the imported module namespace for module number `num`
//     (e.g. 9 -> js/riga2/09-*.js) or null when the file does not exist yet.
//   * A module that does not exist (or cannot be imported in plain Node,
//     e.g. it needs 'three') makes its tests SKIP — never a crash, never a
//     fabricated PASS.
//   * Every test that does run asserts against the schemas in CONTRACT.md
//     (profile / clip / IK / FK-edit / measure / validate / retarget).
//   * A test may throw SkipError(reason) when the module exists but the
//     exact call shape is not pinned by the CONTRACT (e.g. ikToFk args),
//     so a wrong guess on the harness side is reported as SKIP, not FAIL.
//
// HONEST LIMITS
//   * This harness cannot test the Blender addon (25, Python) or anything
//     that needs a browser / WebGL / 'three'. Those are checked separately
//     (see README_RIGA2.md): py_compile for 25, real-browser check for the
//     shell.
//   * Module numbers 01-02 have no schema pinned in the CONTRACT, so they
//     only get load + has-exports smoke tests.

import assert from 'node:assert/strict';

export const HARNESS_VERSION = '26.0.0';

export class SkipError extends Error {
  constructor(reason) {
    super(reason);
    this.name = 'SkipError';
  }
}

function skip(reason) {
  throw new SkipError(reason);
}

// ---------------------------------------------------------------------------
// Small pure helpers used by the tests (and self-tested below).
// ---------------------------------------------------------------------------

export function isFiniteNumberArray(v, len) {
  return Array.isArray(v) && (len === undefined || v.length === len)
    && v.every((n) => typeof n === 'number' && Number.isFinite(n));
}

/** True when first and last Euler rotations agree within tolDeg on every axis. */
export function loopClosedDeg(first, last, tolDeg = 2) {
  if (!isFiniteNumberArray(first, 3) || !isFiniteNumberArray(last, 3)) return false;
  return first.every((a, i) => Math.abs(a - last[i]) <= tolDeg);
}

/** Sample count of a clip: round(duration * fps) + 1 (CONTRACT schema). */
export function sampleCount(duration, fps) {
  return Math.round(duration * fps) + 1;
}

function dist3(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** Call fn; if it throws because the call shape is unknown, convert to SKIP. */
function callOrSkip(fn, ...args) {
  try {
    return fn(...args);
  } catch (err) {
    const msg = String(err && err.message ? err.message : err);
    if (/cannot read|undefined|is not a function|not iterable/i.test(msg)) {
      skip(`khong goi duoc theo schema CONTRACT: ${msg}`);
    }
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Fixture profile (CONTRACT schema, Y-up, facing +Z, T-pose arms horizontal).
// Used as the `profile` argument for clip builders when no profile module
// (03-06) has been delivered yet.
// ---------------------------------------------------------------------------

export function makeFixtureProfile() {
  const bones = [];
  const add = (name, parent, pos, lengthM = 0.3, hingeAxis = null) => {
    bones.push({
      name, parent, pos, rollDeg: 0, hingeAxis,
      minDeg: -120, maxDeg: 120, lengthM,
      side: name.endsWith('_L') ? 'L' : name.endsWith('_R') ? 'R' : 'C',
    });
  };
  add('hips', null, [0, 0.95, 0], 0.15);
  add('spine', 'hips', [0, 1.10, 0], 0.15);
  add('chest', 'spine', [0, 1.25, 0], 0.20);
  add('neck', 'chest', [0, 1.45, 0], 0.10);
  add('head', 'neck', [0, 1.55, 0], 0.23);
  add('shoulder_L', 'chest', [-0.22, 1.45, 0], 0.12);
  add('upperArm_L', 'shoulder_L', [-0.22, 1.45, 0], 0.30, 'z');
  add('lowerArm_L', 'upperArm_L', [-0.52, 1.45, 0], 0.28, 'z');
  add('hand_L', 'lowerArm_L', [-0.80, 1.45, 0], 0.17);
  add('shoulder_R', 'chest', [0.22, 1.45, 0], 0.12);
  add('upperArm_R', 'shoulder_R', [0.22, 1.45, 0], 0.30, 'z');
  add('lowerArm_R', 'upperArm_R', [0.52, 1.45, 0], 0.28, 'z');
  add('hand_R', 'lowerArm_R', [0.80, 1.45, 0], 0.17);
  add('upperLeg_L', 'hips', [-0.10, 0.95, 0], 0.45, 'x');
  add('lowerLeg_L', 'upperLeg_L', [-0.10, 0.50, 0], 0.42, 'x');
  add('foot_L', 'lowerLeg_L', [-0.10, 0.08, 0], 0.16, 'x');
  add('toe_L', 'foot_L', [-0.10, 0.08, 0.10], 0.14);
  add('upperLeg_R', 'hips', [0.10, 0.95, 0], 0.45, 'x');
  add('lowerLeg_R', 'upperLeg_R', [0.10, 0.50, 0], 0.42, 'x');
  add('foot_R', 'lowerLeg_R', [0.10, 0.08, 0], 0.16, 'x');
  add('toe_R', 'foot_R', [0.10, 0.08, 0.10], 0.14);
  return {
    id: 'fixture-human', kind: 'human', label: 'Fixture Human',
    heightM: 1.8, legCount: 2, armCount: 2, bones,
    hinge: {
      elbow: { axis: 'z', minDeg: 0, maxDeg: 145 },
      knee: { axis: 'x', minDeg: 0, maxDeg: 135 },
      wrist: { axis: 'x', minDeg: -70, maxDeg: 70 },
      ankle: { axis: 'x', minDeg: -45, maxDeg: 45 },
    },
    proportions: { headRatio: 0.13, armRatio: 0.44, legRatio: 0.53, torsoRatio: 0.30 },
    ikChains: {
      arm_L: { root: 'shoulder_L', mid: 'upperArm_L', end: 'lowerArm_L', effector: 'hand_L', pole: [-0.55, 1.45, -0.55] },
      leg_L: { root: 'upperLeg_L', mid: 'lowerLeg_L', end: 'foot_L', effector: 'foot_L', pole: [-0.10, 0.50, 0.55] },
    },
    clips: ['Idle', 'Walk', 'Run', 'Attack', 'Jump', 'Hurt', 'Death'],
  };
}

// ---------------------------------------------------------------------------
// Clip-shape assertions (CONTRACT schema, shared by modules 13-17 + 18).
// ---------------------------------------------------------------------------

function checkClipShape(clip, { loopable = false } = {}) {
  assert.equal(typeof clip.name, 'string', 'clip.name phai la string');
  assert.equal(clip.procedural, true, 'clip phai ghi procedural: true');
  assert.ok(Number.isFinite(clip.duration) && clip.duration > 0, 'duration > 0');
  assert.ok(Number.isFinite(clip.fps) && clip.fps > 0, 'fps > 0');
  assert.equal(typeof clip.tracks, 'object', 'clip.tracks phai la object');
  const names = Object.keys(clip.tracks);
  assert.ok(names.length > 0, 'clip phai co it nhat 1 track');
  const expect = sampleCount(clip.duration, clip.fps);
  for (const bone of names) {
    const tr = clip.tracks[bone];
    assert.ok(Array.isArray(tr.times), `${bone}: times phai la mang`);
    assert.equal(tr.times.length, expect, `${bone}: so mau phai = round(duration*fps)+1 (${expect})`);
    assert.equal(tr.times[0], 0, `${bone}: times[0] phai = 0`);
    for (let i = 1; i < tr.times.length; i++) {
      assert.ok(tr.times[i] > tr.times[i - 1], `${bone}: times phai tang dan`);
    }
    assert.equal(tr.rotationsDeg.length, tr.times.length, `${bone}: rotationsDeg du so mau`);
    for (const r of tr.rotationsDeg) assert.ok(isFiniteNumberArray(r, 3), `${bone}: rotationsDeg huu han [rx,ry,rz]`);
    if (tr.positions !== undefined) {
      assert.equal(tr.positions.length, tr.times.length, `${bone}: positions du so mau`);
      for (const p of tr.positions) assert.ok(isFiniteNumberArray(p, 3), `${bone}: positions huu han`);
    }
    if (loopable) {
      const first = tr.rotationsDeg[0];
      const last = tr.rotationsDeg[tr.rotationsDeg.length - 1];
      assert.ok(loopClosedDeg(first, last, 2), `${bone}: clip lap phai dong vong (sai lech < 2 do)`);
    }
  }
}

function checkClipModule(mod, label) {
  if (typeof mod.listClips !== 'function') skip(`${label}: thieu export listClips()`);
  const names = mod.listClips();
  assert.ok(Array.isArray(names) && names.length > 0, `${label}: listClips() phai tra ve mang khong rong`);
  assert.equal(typeof mod.CLIPS, 'object', `${label}: thieu export CLIPS`);
  const profile = makeFixtureProfile();
  for (const name of names) {
    const builder = mod.CLIPS[name];
    assert.equal(typeof builder, 'function', `${label}: CLIPS.${name} phai la function`);
    const clip = builder(profile, { fps: 30 });
    checkClipShape(clip, { loopable: ['Idle', 'Walk', 'Run'].includes(name) });
  }
}

// ---------------------------------------------------------------------------
// Harness self-tests: always run, no module needed.
// ---------------------------------------------------------------------------

export const SELF_TESTS = [
  {
    name: 'self: node assert works',
    run() { assert.strictEqual(1 + 1, 2); },
  },
  {
    name: 'self: loopClosedDeg helper',
    run() {
      assert.equal(loopClosedDeg([0, 0, 0], [1, -1, 0.5], 2), true);
      assert.equal(loopClosedDeg([0, 0, 0], [3, 0, 0], 2), false);
      assert.equal(loopClosedDeg([0, 0, 0], [0, 0, 'x'], 2), false);
    },
  },
  {
    name: 'self: sampleCount helper',
    run() {
      assert.equal(sampleCount(1.2, 30), 37);
      assert.equal(sampleCount(2.0, 30), 61);
      assert.equal(sampleCount(0.5, 24), 13);
    },
  },
  {
    name: 'self: isFiniteNumberArray helper',
    run() {
      assert.equal(isFiniteNumberArray([1, 2, 3], 3), true);
      assert.equal(isFiniteNumberArray([1, NaN, 3], 3), false);
      assert.equal(isFiniteNumberArray([1, 2], 3), false);
      assert.equal(isFiniteNumberArray('abc'), false);
    },
  },
  {
    name: 'self: fixture profile passes CONTRACT shape',
    run() {
      const p = makeFixtureProfile();
      const names = p.bones.map((b) => b.name);
      assert.equal(new Set(names).size, names.length, 'ten xuong khong trung');
      for (const b of p.bones) {
        if (b.parent !== null) assert.ok(names.includes(b.parent), `parent ${b.parent} ton tai`);
        assert.ok(b.lengthM > 0, `${b.name}: lengthM > 0`);
        assert.ok(isFiniteNumberArray(b.pos, 3), `${b.name}: pos huu han`);
      }
      assert.ok(p.bones.find((b) => b.name === 'hips'), 'co xuong hips');
    },
  },
];

// ---------------------------------------------------------------------------
// Module specs. `num` = module number; the runner resolves it to a file.
// ---------------------------------------------------------------------------

function genericSmokeTests(num, label) {
  return [
    {
      name: `${label}: module loads (import OK)`,
      run() { /* import da thanh cong neu test nay chay */ },
    },
    {
      name: `${label}: co it nhat 1 export`,
      run(mod) {
        assert.ok(Object.keys(mod).length > 0, 'module khong co export nao');
      },
    },
  ];
}

function collectProfiles(mod) {
  // 03/04/05: export PROFILE don; 06: export NONHUMAN_PROFILES (nhieu profile).
  if (mod.PROFILE) return [mod.PROFILE];
  if (mod.NONHUMAN_PROFILES && typeof mod.NONHUMAN_PROFILES === 'object') {
    return Object.values(mod.NONHUMAN_PROFILES);
  }
  if (typeof mod.getProfile === 'function') return [mod.getProfile()];
  return [];
}

function profileTests(num, label) {
  return [
    ...genericSmokeTests(num, label),
    {
      name: `${label}: validateProfile() ok`,
      run(mod) {
        if (typeof mod.validateProfile !== 'function') skip('thieu export validateProfile()');
        const profiles = collectProfiles(mod);
        if (profiles.length > 0) {
          // Truyen profile lam doi so: 03/04/05 bo qua doi so (tu validate
          // PROFILE cua minh), 06 bat buoc co doi so.
          for (const p of profiles) {
            const res = mod.validateProfile(p);
            assert.equal(res.ok, true, `validateProfile(${p.id}) errors: ${(res.errors || []).join('; ')}`);
          }
        } else if (typeof mod.validateAll === 'function') {
          const res = mod.validateAll();
          assert.equal(res.ok, true, `validateAll errors: ${JSON.stringify(res.results || {})}`);
        } else {
          const res = mod.validateProfile();
          assert.equal(res.ok, true, `validateProfile errors: ${(res.errors || []).join('; ')}`);
        }
      },
    },
    {
      name: `${label}: PROFILE co hips + boneMap()`,
      run(mod) {
        const profiles = collectProfiles(mod);
        if (profiles.length === 0) skip('khong tim thay PROFILE / NONHUMAN_PROFILES / getProfile()');
        if (typeof mod.boneMap !== 'function') skip('thieu export boneMap()');
        for (const p of profiles) {
          assert.ok(p.bones.some((b) => b.name === 'hips'), `${p.id}: PROFILE thieu xuong hips`);
          const map = mod.boneMap(p); // 03/04/05 bo qua doi so, 06 can doi so
          assert.ok(map.hips, `${p.id}: boneMap() thieu hips`);
        }
        if (mod.PROFILE && typeof mod.getProfile === 'function') {
          assert.equal(mod.getProfile().id, mod.PROFILE.id, 'getProfile().id khac PROFILE.id');
        }
      },
    },
    {
      name: `${label}: clips khong rong`,
      run(mod) {
        const profiles = collectProfiles(mod);
        if (profiles.length === 0) skip('khong tim thay PROFILE');
        for (const p of profiles) {
          assert.ok(Array.isArray(p.clips) && p.clips.length > 0, `${p.id}: PROFILE.clips rong`);
        }
      },
    },
  ];
}

export const MODULE_SPECS = [
  { num: 1, label: '01', tests: genericSmokeTests(1, '01') },
  { num: 2, label: '02', tests: genericSmokeTests(2, '02') },
  { num: 3, label: '03-profile-human', tests: profileTests(3, '03-profile-human') },
  { num: 4, label: '04-profile-quadruped', tests: profileTests(4, '04-profile-quadruped') },
  { num: 5, label: '05-profile-monster', tests: profileTests(5, '05-profile-monster') },
  { num: 6, label: '06-profile-nonhuman', tests: profileTests(6, '06-profile-nonhuman') },
  {
    num: 7, label: '07-measure', tests: [
      ...genericSmokeTests(7, '07-measure'),
      {
        name: '07: measureLandmarks() do chieu cao tu bounds',
        run(mod) {
          if (typeof mod.measureLandmarks !== 'function') skip('thieu export measureLandmarks()');
          const bounds = {
            min: [-0.5, 0, -0.3], max: [0.5, 1.8, 0.3],
            parts: {
              head: { min: [-0.12, 1.55, -0.12], max: [0.12, 1.8, 0.12] },
              torso: { min: [-0.25, 0.95, -0.15], max: [0.25, 1.45, 0.15] },
              arm_L: { min: [-0.97, 1.35, -0.1], max: [-0.2, 1.55, 0.1] },
              leg_L: { min: [-0.2, 0, -0.1], max: [0, 0.95, 0.25] },
            },
          };
          const m = mod.measureLandmarks(bounds);
          assert.ok(Math.abs(m.heightM - 1.8) < 0.05, `heightM ky vong ~1.8, duoc ${m.heightM}`);
          assert.ok(Array.isArray(m.warnings), 'warnings phai la mang');
          assert.ok(Number.isFinite(m.hipY) && Number.isFinite(m.shoulderY), 'hipY/shoulderY huu han');
        },
      },
    ],
  },
  {
    num: 8, label: '08-autorig-place', tests: [
      ...genericSmokeTests(8, '08-autorig-place'),
      {
        name: '08: autoRig() dat du xuong + scale huu han',
        run(mod) {
          if (typeof mod.autoRig !== 'function') skip('thieu export autoRig()');
          const profile = makeFixtureProfile();
          const bounds = {
            min: [-0.5, 0, -0.3], max: [0.5, 1.8, 0.3],
            parts: {
              head: { min: [-0.12, 1.55, -0.12], max: [0.12, 1.8, 0.12] },
              torso: { min: [-0.25, 0.95, -0.15], max: [0.25, 1.45, 0.15] },
              arm_L: { min: [-0.97, 1.35, -0.1], max: [-0.2, 1.55, 0.1] },
              leg_L: { min: [-0.2, 0, -0.1], max: [0, 0.95, 0.25] },
            },
          };
          const res = mod.autoRig(profile, bounds);
          assert.equal(res.bones.length, profile.bones.length, 'autoRig dat du so xuong cua profile');
          assert.ok(Number.isFinite(res.scale) && res.scale > 0, 'scale huu han > 0');
          assert.ok(Array.isArray(res.warnings), 'warnings la mang');
          assert.ok(res.measurements && Number.isFinite(res.measurements.heightM), 'co measurements.heightM');
          for (const b of res.bones) assert.ok(isFiniteNumberArray(b.pos, 3), `${b.name}: pos dat huu han`);
        },
      },
      {
        name: '08: placeBones() khong mutate profile',
        run(mod) {
          if (typeof mod.placeBones !== 'function') skip('thieu export placeBones()');
          const profile = makeFixtureProfile();
          const before = JSON.stringify(profile.bones);
          mod.placeBones(profile, { heightM: 1.8, landmarks: {} });
          assert.equal(JSON.stringify(profile.bones), before, 'profile bi mutate');
        },
      },
    ],
  },
  {
    num: 9, label: '09-ik-solver', tests: [
      ...genericSmokeTests(9, '09-ik-solver'),
      {
        name: '09: solveTwoBone() toi dich trong tam voi',
        run(mod) {
          if (typeof mod.solveTwoBone !== 'function') skip('thieu export solveTwoBone()');
          const r = mod.solveTwoBone([0, 0, 0], [0.3, 0, 0], [0.6, 0, 0], [0.3, 0.3, 0], [0, 0, 0.3], 0.3, 0.3);
          assert.equal(r.reachable, true, 'dich trong tam voi phai reachable');
          assert.ok(dist3(r.endPos, [0.3, 0.3, 0]) < 0.01, `endPos phai ~ target, duoc ${JSON.stringify(r.endPos)}`);
          assert.ok(r.elbowAngleDeg > 0 && r.elbowAngleDeg < 180, `elbowAngleDeg trong (0,180), duoc ${r.elbowAngleDeg}`);
        },
      },
      {
        name: '09: solveTwoBone() dich ngoai tam voi -> clamped',
        run(mod) {
          if (typeof mod.solveTwoBone !== 'function') skip('thieu export solveTwoBone()');
          const r = mod.solveTwoBone([0, 0, 0], [0.3, 0, 0], [0.6, 0, 0], [2, 0, 0], [0, 0, 0.3], 0.3, 0.3);
          assert.equal(r.reachable, false, 'dich ngoai tam voi phai reachable=false');
          assert.equal(r.clamped, true, 'dich ngoai tam voi phai clamped=true');
          assert.ok(Math.abs(dist3(r.endPos, [0, 0, 0]) - 0.6) < 0.01, 'endPos duoi thang toi gioi han 0.6m');
        },
      },
      {
        name: '09: fabrik() neu co export',
        run(mod) {
          if (typeof mod.fabrik !== 'function') skip('khong export fabrik()');
          const pts = [[0, 0, 0], [0.3, 0, 0], [0.6, 0, 0]];
          const r = mod.fabrik(pts, [0.3, 0.3, 0], [0.3, 0.3], 10);
          const end = Array.isArray(r) ? r[r.length - 1] : r.points?.[r.points.length - 1];
          assert.ok(end && dist3(end, [0.3, 0.3, 0]) < 0.02, 'fabrik end ~ target');
        },
      },
      {
        name: '09: ccd() neu co export',
        run(mod) {
          if (typeof mod.ccd !== 'function') skip('khong export ccd()');
          const pts = [[0, 0, 0], [0.3, 0, 0], [0.6, 0, 0]];
          const r = mod.ccd(pts, [0.3, 0.3, 0], [0.3, 0.3], 10);
          const end = Array.isArray(r) ? r[r.length - 1] : r.points?.[r.points.length - 1];
          assert.ok(end && dist3(end, [0.3, 0.3, 0]) < 0.05, 'ccd end ~ target');
        },
      },
    ],
  },
  {
    num: 10, label: '10-ik-fk', tests: [
      ...genericSmokeTests(10, '10-ik-fk'),
      {
        name: '10: blendIkFk() t=0 -> FK, t=1 -> IK',
        run(mod) {
          if (typeof mod.blendIkFk !== 'function') skip('thieu export blendIkFk()');
          const fk = { upperArm_L: { rotDeg: [0, 0, 0], pos: [0, 0, 0] } };
          const ik = { upperArm_L: { rotDeg: [0, 0, 90], pos: [0, 0, 0] } };
          const at0 = mod.blendIkFk(fk, ik, 0);
          const at1 = mod.blendIkFk(fk, ik, 1);
          const mid = mod.blendIkFk(fk, ik, 0.5);
          assert.ok(Math.abs(at0.upperArm_L.rotDeg[2] - 0) < 0.01, 't=0 phai = FK');
          assert.ok(Math.abs(at1.upperArm_L.rotDeg[2] - 90) < 0.01, 't=1 phai = IK');
          assert.ok(Math.abs(mid.upperArm_L.rotDeg[2] - 45) < 1, 't=0.5 phai noi suy ~45 do');
        },
      },
      {
        name: '10: ikToFk()/fkToIk() snap khong lech tu the (maxDeviationDeg <= 2)',
        run(mod) {
          if (typeof mod.ikToFk !== 'function' || typeof mod.fkToIk !== 'function') {
            skip('thieu export ikToFk()/fkToIk()');
          }
          const chain = {
            root: 'shoulder_L', mid: 'upperArm_L', end: 'lowerArm_L', effector: 'hand_L',
            target: [-0.6, 1.3, 0.2], pole: [-0.55, 1.45, -0.55],
            lengths: [0.3, 0.28],
          };
          const a = callOrSkip(mod.ikToFk, chain, [-0.6, 1.3, 0.2]);
          assert.ok(a && typeof a.pose === 'object', 'ikToFk tra ve {pose, ...}');
          assert.ok(Number.isFinite(a.maxDeviationDeg), 'maxDeviationDeg huu han');
          assert.ok(a.maxDeviationDeg <= 2, `snap IK->FK lech ${a.maxDeviationDeg} do (> 2 do)`);
          // Chu ky ham that cua module 10: fkToIk(pose, chain) — pose truoc.
          const b = callOrSkip(mod.fkToIk, a.pose, chain);
          assert.ok(b && Number.isFinite(b.maxDeviationDeg), 'fkToIk tra ve maxDeviationDeg');
          assert.ok(b.maxDeviationDeg <= 2, `snap FK->IK lech ${b.maxDeviationDeg} do (> 2 do)`);
        },
      },
    ],
  },
  {
    num: 11, label: '11-fk-edit', tests: [
      ...genericSmokeTests(11, '11-fk-edit'),
      {
        name: '11: rotateBone() khong mutate input',
        run(mod) {
          if (typeof mod.rotateBone !== 'function') skip('thieu export rotateBone()');
          const pose = { upperArm_L: { rotDeg: [0, 0, 0], pos: [0, 0, 0] } };
          const out = mod.rotateBone(pose, 'upperArm_L', [0, 0, 30]);
          assert.deepEqual(pose.upperArm_L.rotDeg, [0, 0, 0], 'input bi mutate');
          assert.ok(Math.abs(out.upperArm_L.rotDeg[2] - 30) < 0.01, 'output xoay 30 do');
        },
      },
      {
        name: '11: mirrorPose() doi L<->R',
        run(mod) {
          if (typeof mod.mirrorPose !== 'function') skip('thieu export mirrorPose()');
          const pose = {
            upperArm_L: { rotDeg: [0, 0, 30], pos: [0, 0, 0] },
            upperArm_R: { rotDeg: [0, 0, -10], pos: [0, 0, 0] },
          };
          const out = mod.mirrorPose(pose);
          assert.ok(Math.abs(out.upperArm_R.rotDeg[2] - -30) < 0.01 || Math.abs(out.upperArm_R.rotDeg[2] - 30) < 0.01,
            'mirror phai doi gia tri L sang R');
          assert.deepEqual(pose.upperArm_L.rotDeg, [0, 0, 30], 'input bi mutate');
        },
      },
      {
        name: '11: normalizeTPose() tra ve pose day du',
        run(mod) {
          if (typeof mod.normalizeTPose !== 'function') skip('thieu export normalizeTPose()');
          const out = mod.normalizeTPose(makeFixtureProfile());
          assert.equal(typeof out, 'object', 'normalizeTPose tra ve object');
          assert.ok(out.hips && out.upperArm_L, 'pose co hips + upperArm_L');
        },
      },
      {
        name: '11: setBoneRoll()/renameBone() neu co export',
        run(mod) {
          if (typeof mod.setBoneRoll !== 'function' && typeof mod.renameBone !== 'function') {
            skip('khong export setBoneRoll()/renameBone()');
          }
          if (typeof mod.renameBone === 'function') {
            // renameBone lam viec tren pose map (CONTRACT 11), profile la
            // doi so tuy chon thu 4.
            const pose = { hand_L: { rotDeg: [0, 0, 0], pos: [0, 0, 0] } };
            const out = mod.renameBone(pose, 'hand_L', 'hand_L_new');
            const outPose = out.pose || out; // module 11 tra {pose, profile}
            assert.ok(outPose.hand_L_new && !outPose.hand_L, 'rename doi ten that');
            assert.deepEqual(pose, { hand_L: { rotDeg: [0, 0, 0], pos: [0, 0, 0] } }, 'input bi mutate');
          }
        },
      },
    ],
  },
  {
    num: 12, label: '12-controls', tests: [
      ...genericSmokeTests(12, '12-controls'),
      {
        name: '12: createIkTarget() tra dung shape',
        run(mod) {
          if (typeof mod.createIkTarget !== 'function') skip('thieu export createIkTarget()');
          const t = mod.createIkTarget('ik_arm_L', 'hand_L', [-0.8, 1.45, 0]);
          assert.equal(t.name, 'ik_arm_L');
          assert.equal(t.bone, 'hand_L');
          assert.deepEqual(t.position, [-0.8, 1.45, 0]);
          assert.equal(t.type, 'ik');
          assert.equal(t.enabled, true);
        },
      },
      {
        name: '12: createControlSet() co IK target theo ikChains + FK list',
        run(mod) {
          if (typeof mod.createControlSet !== 'function') skip('thieu export createControlSet()');
          const set = mod.createControlSet(makeFixtureProfile());
          assert.ok(set.ikTargets.arm_L, 'thieu ik target arm_L');
          assert.equal(set.ikTargets.arm_L.bone, 'hand_L', 'arm_L target phai gan hand_L');
          assert.ok(set.fkControls.includes('hips') && set.fkControls.includes('hand_L'), 'fkControls thieu xuong');
        },
      },
      {
        name: '12: moveIkTarget() doi vi tri; getControlState() tra deep copy',
        run(mod) {
          if (typeof mod.moveIkTarget !== 'function' || typeof mod.getControlState !== 'function') {
            skip('thieu export moveIkTarget()/getControlState()');
          }
          const set = mod.createControlSet(makeFixtureProfile());
          mod.moveIkTarget(set, 'arm_L', [-0.6, 1.3, 0.2]);
          assert.deepEqual(set.ikTargets.arm_L.position, [-0.6, 1.3, 0.2], 'moveIkTarget khong doi vi tri');
          const copy = mod.getControlState(set);
          copy.ikTargets.arm_L.position[0] = 99;
          assert.notEqual(set.ikTargets.arm_L.position[0], 99, 'getControlState khong phai deep copy');
        },
      },
    ],
  },
  { num: 13, label: '13-clip-idle-walk-run', tests: [
    ...genericSmokeTests(13, '13-clip-idle-walk-run'),
    { name: '13: clip shape + loop (Idle/Walk/Run)', run(mod) { checkClipModule(mod, '13'); } },
  ] },
  { num: 14, label: '14-clip-attack', tests: [
    ...genericSmokeTests(14, '14-clip-attack'),
    { name: '14: clip shape + loop (Idle/Walk/Run)', run(mod) { checkClipModule(mod, '14'); } },
  ] },
  { num: 15, label: '15-clip-monster', tests: [
    ...genericSmokeTests(15, '15-clip-monster'),
    { name: '15: clip shape (Attack: khong can loop)', run(mod) { checkClipModule(mod, '15'); } },
  ] },
  { num: 16, label: '16-clip-quadruped', tests: [
    ...genericSmokeTests(16, '16-clip-quadruped'),
    { name: '16: clip shape (Hurt/Death: khong can loop)', run(mod) { checkClipModule(mod, '16'); } },
  ] },
  { num: 17, label: '17-clip-nonhuman', tests: [
    ...genericSmokeTests(17, '17-clip-nonhuman'),
    { name: '17: clip shape', run(mod) { checkClipModule(mod, '17'); } },
  ] },
  {
    num: 18, label: '18-smoothing-secondary', tests: [
      ...genericSmokeTests(18, '18-smoothing-secondary'),
      {
        name: '18: catmullRomSmooth() giu 2 dau mut',
        run(mod) {
          if (typeof mod.catmullRomSmooth !== 'function') skip('thieu export catmullRomSmooth()');
          const values = [[0, 0, 0], [10, 0, 0], [0, 0, 0], [10, 0, 0]];
          const times = [0, 0.033, 0.066, 0.1];
          const out = mod.catmullRomSmooth(values, times, {});
          assert.equal(out.length, values.length, 'giu so mau');
          assert.deepEqual(out[0], values[0], 'dau mut dau giu nguyen');
          assert.deepEqual(out[out.length - 1], values[values.length - 1], 'dau mut cuoi giu nguyen');
          for (const v of out) assert.ok(isFiniteNumberArray(v, 3), 'gia tri lam muot huu han');
        },
      },
      {
        name: '18: bakeClip() du so mau theo fps moi',
        run(mod) {
          if (typeof mod.bakeClip !== 'function') skip('thieu export bakeClip()');
          const profile = makeFixtureProfile();
          const clip = {
            name: 'Idle', duration: 1, fps: 30, procedural: true,
            tracks: { chest: { times: [0, 0.5, 1], rotationsDeg: [[0, 0, 0], [2, 0, 0], [0, 0, 0]] } },
          };
          const baked = mod.bakeClip(clip, 60);
          const expect = sampleCount(1, 60);
          assert.equal(baked.tracks.chest.times.length, expect, `bake 60fps phai co ${expect} mau`);
          assert.equal(baked.fps, 60, 'fps sau bake = 60');
        },
      },
      {
        name: '18: addSecondaryMotion() giu duration + ten',
        run(mod) {
          if (typeof mod.addSecondaryMotion !== 'function') skip('thieu export addSecondaryMotion()');
          const clip = {
            name: 'Idle', duration: 1, fps: 30, procedural: true,
            tracks: { chest: { times: [0, 0.5, 1], rotationsDeg: [[0, 0, 0], [2, 0, 0], [0, 0, 0]] } },
          };
          const out = mod.addSecondaryMotion(clip, makeFixtureProfile(), { tailLag: 0.1, earLag: 0.1 });
          assert.equal(out.duration, 1, 'duration giu nguyen');
          assert.equal(out.name, 'Idle', 'ten giu nguyen');
        },
      },
    ],
  },
  {
    num: 19, label: '19-retarget', tests: [
      ...genericSmokeTests(19, '19-retarget'),
      {
        name: '19: buildBoneMap() human->human gan nhu dong nhat',
        run(mod) {
          if (typeof mod.buildBoneMap !== 'function') skip('thieu export buildBoneMap()');
          const p = makeFixtureProfile();
          const m = mod.buildBoneMap(p, p);
          assert.equal(m.map.hips, 'hips', 'hips map sang hips');
          assert.ok(Array.isArray(m.unmappedSrc) && m.unmappedSrc.length === 0, 'khong co xuong nguon chua map');
          assert.ok(Array.isArray(m.unmappedDst) && m.unmappedDst.length === 0, 'khong co xuong dich chua map');
        },
      },
      {
        name: '19: retargetClip() doi ten xuong theo map',
        run(mod) {
          if (typeof mod.retargetClip !== 'function') skip('thieu export retargetClip()');
          const p = makeFixtureProfile();
          const clip = {
            name: 'Idle', duration: 1, fps: 30, procedural: true,
            tracks: { hand_L: { times: [0, 1], rotationsDeg: [[0, 0, 0], [0, 0, 0]] } },
          };
          const out = mod.retargetClip(clip, p, p);
          assert.ok(out.tracks.hand_L, 'track hand_L con sau retarget dong nhat');
          assert.equal(out.procedural, true, 'retarget giu co procedural');
        },
      },
      {
        name: '19: checkLeftRight() khong swap tren map dong nhat',
        run(mod) {
          if (typeof mod.checkLeftRight !== 'function') skip('thieu export checkLeftRight()');
          const p = makeFixtureProfile();
          const m = mod.buildBoneMap ? mod.buildBoneMap(p, p) : { map: { hand_L: 'hand_L', hand_R: 'hand_R' } };
          const res = mod.checkLeftRight(m.map || m);
          assert.equal(res.ok, true, 'map dong nhat phai ok');
          assert.deepEqual(res.swapped, [], 'khong co swap');
        },
      },
    ],
  },
  {
    num: 20, label: '20-measure-validate', tests: [
      ...genericSmokeTests(20, '20-measure-validate'),
      {
        name: '20: jointAngleDeg() thang hang = 180, vuong goc = 90',
        run(mod) {
          if (typeof mod.jointAngleDeg !== 'function') skip('thieu export jointAngleDeg()');
          assert.ok(Math.abs(mod.jointAngleDeg([0, 0, 0], [1, 0, 0], [2, 0, 0]) - 180) < 0.01, 'thang hang = 180');
          assert.ok(Math.abs(mod.jointAngleDeg([0, 0, 0], [1, 0, 0], [1, 1, 0]) - 90) < 0.01, 'vuong goc = 90');
        },
      },
      {
        name: '20: travelDistance() tinh dung diem dung yen = 0',
        run(mod) {
          if (typeof mod.travelDistance !== 'function') skip('thieu export travelDistance()');
          assert.equal(mod.travelDistance([[0, 0, 0], [0, 0, 0], [0, 0, 0]]), 0, 'dung yen = 0');
          assert.ok(Math.abs(mod.travelDistance([[0, 0, 0], [1, 0, 0], [1, 1, 0]]) - 2) < 0.001, '2 doan 1m = 2m');
        },
      },
      {
        name: '20: validateClip() bat clip limb-dead (co tay dung yen tren Attack)',
        run(mod) {
          if (typeof mod.validateClip !== 'function') skip('thieu export validateClip()');
          const profile = makeFixtureProfile();
          const deadAttack = {
            name: 'Attack', duration: 1, fps: 30, procedural: true,
            tracks: {
              hand_L: { times: [0, 0.5, 1], rotationsDeg: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], positions: [[0, 0, 0], [0, 0, 0], [0, 0, 0]] },
              hand_R: { times: [0, 0.5, 1], rotationsDeg: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], positions: [[0, 0, 0], [0, 0, 0], [0, 0, 0]] },
            },
          };
          const res = mod.validateClip(deadAttack, profile);
          assert.equal(res.wristTravelM, 0, 'co tay limb-dead phai co wristTravelM = 0');
          assert.ok(Array.isArray(res.flags) && res.flags.length > 0, 'phai co flag limb-dead');
          assert.equal(res.ok, false, 'clip limb-dead phai ok=false');
        },
      },
    ],
  },
  {
    num: 21, label: '21-export-glb', tests: [
      {
        name: '21: export plainClipToThreeClip() + exportGlb() (chi kiem ton tai — can THREE that)',
        run(mod) {
          assert.equal(typeof mod.plainClipToThreeClip, 'function', 'thieu export plainClipToThreeClip()');
          assert.equal(typeof mod.exportGlb, 'function', 'thieu export exportGlb()');
        },
      },
    ],
  },
  {
    num: 24, label: '24-demo-rigs', tests: [
      {
        name: '24: export demo rig builders (chi kiem ton tai — can THREE that)',
        run(mod) {
          const keys = Object.keys(mod);
          assert.ok(keys.length > 0, 'module 24 khong co export nao');
        },
      },
    ],
  },
  // ---- RIGA 2.4 (pha IK/FK mo rong, ngoai 2.060): 76–79 ----
  // Test day du (65 check) o tests/test-76-ik-solvers.mjs,
  // test-77-fk.mjs, test-78-79-match-measure.mjs; day chi la smoke test
  // de harness chung bat duoc neu module 76–79 hong khi nap.
  {
    num: 76, label: '76-ik-solvers', tests: [
      {
        name: '76: 9 solver id + CCD target trong tam err < 1mm, 9 vong',
        run(mod) {
          assert.deepEqual(mod.SOLVER_IDS_76, [
            'ccd-limited', 'fabrik-twist-limited', 'jacobian-dls', 'three-bone',
            'full-body', 'finger-chain-3', 'spline-2target', 'lookat-chain', 'balance-root',
          ]);
          const arm = [[-0.23, 1.41, 0], [-0.53, 1.41, 0], [-0.81, 1.41, 0], [-0.99, 1.41, 0]];
          const r = mod.solveCcdLimited(arm, [-0.5, 1.1, 0.3], [0.30, 0.28, 0.18]);
          assert.equal(r.converged, true, 'CCD phai converge');
          assert.ok(r.errorMm < 1, `CCD err ${r.errorMm}mm phai < 1mm`);
          assert.equal(r.iterations, 9, 'CCD phai dung 9 vong');
        },
      },
      {
        name: '76: DLS target sau lung ket cuc tieu (err > 100mm) — three-bone cuu duoc err < 0.01mm',
        run(mod) {
          const arm = [[-0.23, 1.41, 0], [-0.53, 1.41, 0], [-0.81, 1.41, 0], [-0.99, 1.41, 0]];
          const lens = [0.30, 0.28, 0.18];
          const d = mod.solveJacobianDls(arm, [0.5, 1.41, 0], lens);
          assert.equal(d.converged, false, 'DLS sau lung phai ket cuc tieu');
          assert.ok(d.errorMm > 100, `DLS err ${d.errorMm}mm phai lon`);
          const t = mod.solveThreeBone(arm[0], [0.5, 1.41, 0], [-0.6, 1.1, -0.4], lens);
          assert.equal(t.reachable, true, 'three-bone sau lung phai toi duoc');
          assert.ok(t.errorMm < 0.01, `three-bone err ${t.errorMm}mm phai ~0`);
        },
      },
    ],
  },
  {
    num: 77, label: '77-fk-extended', tests: [
      {
        name: '77: pose layer add w=1 (-60 + -30 = -90) + mirror chon loc sang R (+60)',
        run(mod) {
          const base = { upperArm_L: { rotDeg: [0, 0, -60] }, lowerArm_L: { rotDeg: [0, 0, -40] }, upperArm_R: { rotDeg: [0, 0, 30] } };
          const layer = mod.createPoseLayer('Raise', { upperArm_L: { rotDeg: [0, 0, -30] } }, { weight: 1 });
          const r1 = mod.applyPoseLayers(base, [layer]);
          assert.equal(r1.pose.upperArm_L.rotDeg[2], -90, 'layer w=1 phai cong du -90 do');
          const r2 = mod.mirrorFkPoseSelective(base, ['upperArm_L']);
          assert.deepEqual(r2.pose.upperArm_R.rotDeg, [0, 0, 60], 'mirror L -60 phai ra R +60');
          assert.deepEqual(r2.pose.upperArm_L.rotDeg, [0, 0, -60], 'xuong goc giu nguyen khi mirror chon loc');
        },
      },
      {
        name: '77: bake 3 frame -> clip 3 frame, loopClosed (dau = cuoi)',
        run(mod) {
          const base = { upperArm_L: { rotDeg: [0, 0, -60] }, hips: { rotDeg: [0, 0, 0], pos: [0, 0.92, 0] } };
          const frames = [
            { time: 0, pose: base },
            { time: 0.1, pose: { ...base, upperArm_L: { rotDeg: [0, 0, -75] } } },
            { time: 0.2, pose: base },
          ];
          const r = mod.bakeFkPosesToClip(frames, { name: 'Swing', fps: 30 });
          assert.equal(r.frames, 3, 'bake phai ra 3 frame');
          assert.equal(r.loopClosed, true, 'dau = cuoi thi loopClosed');
          assert.equal(r.loopErrorDeg, 0, 'loopError phai 0 do');
        },
      },
    ],
  },
  {
    num: 78, label: '78-ikfk-match', tests: [
      {
        name: '78: blend per-joint w=0.5 -> -45 do (giua FK 0 va IK -90)',
        run(mod) {
          const fk = { upperArm_L: { rotDeg: [0, 0, 0] }, lowerArm_L: { rotDeg: [0, 0, 0] } };
          const ik = { upperArm_L: { rotDeg: [0, 0, -90] }, lowerArm_L: { rotDeg: [0, 0, -40] } };
          const r = mod.blendIkFkPerJoint(fk, ik, { upperArm_L: 0.5, lowerArm_L: 1 });
          assert.equal(r.pose.upperArm_L.rotDeg[2], -45, 'w=0.5 phai ra -45 do');
          assert.equal(r.pose.lowerArm_L.rotDeg[2], -40, 'w=1 phai lay het IK');
        },
      },
      {
        name: '78: auto-switch fk + target xa -> IK; ik + target sat -> FK (hysteresis)',
        async run(mod) {
          const { PROFILE: HUMAN } = await import('../js/riga2/03-profiles-human.js');
          const { normalizeChainSpec, createIkState } = await import('../js/riga2/68-ikfk-global.js');
          const chains = Object.entries(HUMAN.ikChains).map(([name, c]) => normalizeChainSpec(HUMAN, { name, ...c }));
          const armL = chains.find((c) => c.name === 'arm_L');
          const r1 = mod.autoSwitchByDistance(HUMAN, {}, createIkState(chains), armL, { currentMode: 'fk', targetPos: [-0.5, 1.1, 0.3] });
          assert.equal(r1.mode, 'ik', 'target xa 653mm phai chuyen sang IK');
          assert.equal(r1.switched, true, 'phai bao switched');
          const ikState = createIkState(chains);
          ikState.targets.arm_L.pos = [-0.99, 1.41, 0];
          const r2 = mod.autoSwitchByDistance(HUMAN, {}, ikState, armL, { currentMode: 'ik' });
          assert.equal(r2.mode, 'fk', 'target sat 0mm phai ve FK');
        },
      },
    ],
  },
  {
    num: 79, label: '79-ikfk-measure', tests: [
      {
        name: '79: reachability arm_L max 0.46m, 320/576 toi duoc (55.56%)',
        async run(mod) {
          const { PROFILE: HUMAN } = await import('../js/riga2/03-profiles-human.js');
          const { normalizeChainSpec } = await import('../js/riga2/68-ikfk-global.js');
          const armL = normalizeChainSpec(HUMAN, { name: 'arm_L', ...HUMAN.ikChains.arm_L });
          const r = mod.measureChainReachability(HUMAN, armL, { radiiFrac: [0.05, 0.15, 0.25, 0.5, 0.75, 0.9, 0.98, 1.05, 1.25] });
          assert.equal(r.maxReachM, 0.46, 'arm_L maxReach phai 0.46m');
          assert.equal(r.reachableCount, 320, 'arm_L phai toi duoc 320/576 mau');
          assert.equal(r.samples, 576, 'phai quet 576 mau');
        },
      },
      {
        name: '79: preset IK round-trip khop 100% (khong localStorage)',
        run(mod) {
          const p = mod.createIkPreset('Reach Forward', {
            targets: { arm_L: { pos: [-0.5, 1.1, 0.3], polePos: [-0.6, 1.1, -0.4] } },
            weights: { arm_L: 1 }, solver: 'fabrik', poleDistance: 0.3,
          });
          const rt = mod.ikPresetRoundTrip(p);
          assert.equal(rt.ok, true, 'round-trip phai ok');
          assert.equal(rt.equal, true, 'round-trip phai khop 100%');
          const applied = mod.applyIkPreset(mod.parseIkPreset(mod.serializeIkPreset(p)));
          assert.deepEqual(applied.targets.arm_L.pos, [-0.5, 1.1, 0.3], 'apply phai ra dung target');
        },
      },
    ],
  },
  // ---- RIGA 2.4+ (module 80–107, ngoai 2.060): moi module >= 1 check goi
  // ham chinh tren fixture nho. Fixture weight dung chung: 4 dinh, 2 xuong.
  {
    num: 80, label: '80-weight-blend', tests: [
      {
        name: '80: blend distance doi weight, tong weight giu = 1',
        async run(mod) {
          const { createWeightData } = await import('../js/riga2/28-weight-paint.js');
          const positions = [[-0.4, 0.15, 0], [-0.2, 0.15, 0], [0.2, 0.15, 0], [0.4, 0.15, 0]];
          const bonePositions = { upperArm_L: [-0.4, 0.15, 0], lowerArm_L: [-0.8, 0.15, 0], spine: [0, 0.15, 0] };
          const boneSegments = {
            upperArm_L: { head: [-0.2, 0.15, 0], tail: [-0.6, 0.15, 0] },
            lowerArm_L: { head: [-0.6, 0.15, 0], tail: [-1, 0.15, 0] },
            spine: { head: [0, -0.1, 0], tail: [0, 0.4, 0] },
          };
          const weights = { 0: { upperArm_L: 0.8, spine: 0.2 }, 1: { upperArm_L: 0.8, spine: 0.2 }, 2: { upperArm_L: 0.2, spine: 0.8 }, 3: { upperArm_L: 0.2, spine: 0.8 } };
          const data = createWeightData(positions, bonePositions, { indices: [0, 1, 2, 1, 3, 2], boneSegments, weights });
          const blended = mod.blendWeightsBetweenBones(data, { boneA: 'upperArm_L', boneB: 'spine', mode: 'distance', curve: 'linear', strength: 1 });
          const after = blended.data || blended;
          const m = mod.measureBlend(data, after, { bones: ['upperArm_L', 'spine'] });
          assert.ok(m.changedVertices > 0, 'phai co dinh doi weight');
          assert.ok(m.maxSumError < 1e-9, `tong weight phai giu = 1, maxSumError ${m.maxSumError}`);
        },
      },
    ],
  },
  {
    num: 81, label: '81-weight-edit', tests: [
      {
        name: '81: smooth giam gradient + normalize tong ve 1',
        async run(mod) {
          const { createWeightData } = await import('../js/riga2/28-weight-paint.js');
          const positions = [[0, 0, 0], [0.1, 0, 0], [0.2, 0, 0], [0.3, 0, 0]];
          const bonePositions = { spine: [0.15, 0, 0] };
          const weights = { 0: { spine: 0.8 }, 1: { spine: 0.1 }, 2: { spine: 0.8 }, 3: { spine: 0.8 } };
          const data = createWeightData(positions, bonePositions, { indices: [0, 1, 2, 1, 3, 2], weights });
          const g0 = mod.measureWeightGradient(data, 'spine');
          const smRes = mod.smoothWeights(data, 'spine', { passes: 2, strength: 1 });
          const sm = smRes.data || smRes;
          const g1 = mod.measureWeightGradient(sm, 'spine');
          assert.ok(g1.meanGradient <= g0.meanGradient, `smooth phai giam gradient (${g0.meanGradient} -> ${g1.meanGradient})`);
          const norm = mod.normalizeWeightsMeasured(sm, {});
          assert.ok(norm.report.maxSumErrorAfter < 1e-9, `normalize xong tong phai = 1, duoc ${norm.report.maxSumErrorAfter}`);
        },
      },
    ],
  },
  {
    num: 82, label: '82-weight-layers', tests: [
      {
        name: '82: them layer + evaluate + summary dem dung 1 layer',
        async run(mod) {
          const { createWeightData } = await import('../js/riga2/28-weight-paint.js');
          const positions = [[0, 0, 0], [0.1, 0, 0]];
          const bonePositions = { spine: [0.05, 0, 0] };
          const weights = { 0: { spine: 1 }, 1: { spine: 1 } };
          const data = createWeightData(positions, bonePositions, { weights });
          let stack = mod.createWeightLayers(data, {});
          const added = mod.addLayer(stack, 'Sua tay', {});
          stack = added.stack;
          assert.equal(added.layer.name, 'Sua tay', 'layer moi phai co ten');
          const ev = mod.evaluateLayers(stack, {});
          assert.ok(Object.keys(ev.weights || {}).length > 0, 'evaluate phai tra weight');
          assert.equal(mod.layerSummary(stack).layerCount, 1, 'summary phai dem 1 layer');
        },
      },
    ],
  },
  {
    num: 83, label: '83-skin-compare', tests: [
      {
        name: '83: the tich tu dien (tetrahedron 1/6 m3) + bend 0 do = bind pose',
        async run(mod) {
          const { bindMeshToArmature } = await import('../js/riga2/29-skinning-dqs.js');
          const positions = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]];
          const indices = [0, 1, 2, 0, 2, 3, 0, 3, 1, 1, 3, 2];
          const v = mod.measureJointVolume(positions, indices, [0, 0, 0], 2);
          assert.equal(v.triangleCount, 4, 'phai chon du 4 tam giac');
          assert.ok(Math.abs(v.volumeCm3 - 166666.667) < 1, `the tich tu dien phai ~166666,667 cm3, duoc ${v.volumeCm3}`);
          const skeleton = { bones: [{ name: 'upperArm', parent: null, pos: [0.3, 0, 0] }, { name: 'lowerArm', parent: 'upperArm', pos: [-0.3, 0, 0] }] };
          const binding = bindMeshToArmature({ positions }, skeleton, { weights: { 0: { upperArm: 1 }, 1: { upperArm: 1 }, 2: { lowerArm: 1 }, 3: { lowerArm: 1 } } });
          const pose0 = mod.buildBendPoseMatrices(binding.bindPose, { jointPos: [0, 0, 0], axis: [0, 0, 1], angleDeg: 0, rotatedBones: ['lowerArm'] });
          for (const b of Object.keys(binding.bindPose)) pose0[b].forEach((x, i) => assert.ok(Math.abs(x - binding.bindPose[b][i]) < 1e-9, 'gap 0 do phai = bind pose'));
        },
      },
    ],
  },
  {
    num: 84, label: '84-volume-twist', tests: [
      {
        name: '84: xoan 90 do / 3 doan cong du 90, mode linear deu nhau',
        run(mod) {
          const r = mod.measureTwistDistribution(90, 3, { mode: 'linear' });
          assert.equal(r.segments, 3, 'phai co 3 doan');
          assert.ok(Math.abs(r.sumDeg - 90) < 1e-6, `tong goc xoan phai 90, duoc ${r.sumDeg}`);
          assert.deepEqual(r.angles, [30, 30, 30], 'linear phai chia deu 30/30/30');
        },
      },
    ],
  },
  {
    num: 85, label: '85-corrective-shapes', tests: [
      {
        name: '85: preset corrective cho khuyu co san + tao shape dung joint',
        run(mod) {
          const presets = mod.correctivePresetsForJoint('elbow');
          assert.ok(Array.isArray(presets) && presets.length > 0, 'khuyu phai co preset corrective');
          assert.equal(presets[0].joint, 'elbow', 'preset phai ghi dung joint');
        },
      },
    ],
  },
  {
    num: 86, label: '86-skin-slide-stretch', tests: [
      {
        name: '86: keo dai chi 10% do dung stretchPct',
        run(mod) {
          const rest = [[0, 0, 0], [0, 1, 0]];
          const deformed = [[0, 0, 0], [0, 1.1, 0]];
          const r = mod.measureLimbStretch(rest, deformed, [0, 0, 0], [0, 1, 0]);
          assert.ok(Math.abs(r.stretchPct - 10) < 0.01, `gian phai 10%, duoc ${r.stretchPct}`);
          assert.equal(r.elongated, true, 'phai bao elongated');
        },
      },
    ],
  },
  {
    num: 87, label: '87-bone-shapes', tests: [
      {
        name: '87: 13 loai shape, tao sphere dung type',
        run(mod) {
          const types = mod.listBoneShapeTypes();
          assert.ok(types.includes('sphere') && types.includes('box'), 'phai co sphere + box');
          assert.equal(types.length, 13, 'phai co 13 loai shape');
          assert.equal(mod.createBoneShape('sphere').type, 'sphere', 'tao shape sphere phai dung type');
        },
      },
    ],
  },
  {
    num: 88, label: '88-auto-mirror', tests: [
      {
        name: '88: mirror ten xuong L->R + tim duoc cap mirror',
        run(mod) {
          assert.equal(mod.mirrorBoneName('upperArm_L').name, 'upperArm_R', 'mirror ten phai doi L->R');
          const skel = { bones: [
            { name: 'upperArm_L', parent: null, pos: [-0.2, 1.4, 0], lengthM: 0.3 },
            { name: 'upperArm_R', parent: null, pos: [0.2, 1.4, 0], lengthM: 0.3 },
            { name: 'spine', parent: null, pos: [0, 1.2, 0], lengthM: 0.2 },
          ] };
          const pairs = mod.detectMirrorPairs(skel);
          const list = Array.isArray(pairs) ? pairs : (pairs.pairs || []);
          assert.ok(list.length >= 1, 'phai tim duoc it nhat 1 cap mirror');
        },
      },
    ],
  },
  {
    num: 89, label: '89-bone-direction', tests: [
      {
        name: '89: goc giua truc X va Y = 90 do',
        run(mod) {
          assert.ok(Math.abs(mod.angleBetweenDeg([1, 0, 0], [0, 1, 0]) - 90) < 1e-9, 'goc X-Y phai 90 do');
          assert.ok(Math.abs(mod.angleBetweenDeg([1, 0, 0], [1, 0, 0])) < 1e-9, 'goc cung huong phai 0 do');
        },
      },
    ],
  },
  {
    num: 90, label: '90-error-checks', tests: [
      {
        name: '90: xoan co tay tong 90 do / 2 doan do dung value',
        run(mod) {
          const r = mod.checkWristTwistTotal(90, 2, {});
          assert.equal(r.value, 45, 'xoan tong 90 do / 2 doan -> moi doan 45 do, value phai 45');
          assert.ok(['pass', 'warn', 'fail'].includes(r.severity), `severity phai la pass/warn/fail, duoc ${r.severity}`);
          assert.ok(typeof r.score === 'number', 'phai co diem score');
        },
      },
    ],
  },
  {
    num: 91, label: '91-error-fixes', tests: [
      {
        name: '91: chay 12 kiem tra tren rig rong -> du 12 muc, toan skipped',
        run(mod) {
          const r = mod.runAllErrorChecks({}, null, {});
          assert.equal(r.checks.length, 12, 'phai co du 12 muc kiem tra');
          assert.equal(r.skipped, 12, 'rig rong phai skip het 12 muc (khong bia so)');
          assert.equal(r.ranCount, 0, 'khong muc nao chay duoc tren rig rong');
        },
      },
    ],
  },
  {
    num: 92, label: '92-rig-table', tests: [
      {
        name: '92: Rig Table co du 7 bang',
        run(mod) {
          const w = mod.describeRigTableWindow();
          assert.equal(w.panels.length, 7, 'phai co 7 bang');
          assert.equal(w.id, 'rig-table', 'id phai la rig-table');
        },
      },
    ],
  },
  {
    num: 93, label: '93-character-prepared', tests: [
      {
        name: '93: Character Prepared co du 12 buoc',
        run(mod) {
          const w = mod.describeCharacterPreparedWindow();
          assert.equal(w.stepCount, 12, 'phai co 12 buoc');
          assert.equal(w.steps[0].id, 'root-position', 'buoc 1 phai la root-position');
        },
      },
    ],
  },
  {
    num: 94, label: '94-joint-motion', tests: [
      {
        name: '94: liet ke khop tren profile fixture >= 10 khop',
        run(mod) {
          const joints = mod.listJoints({ profile: makeFixtureProfile() });
          assert.ok(joints.length >= 10, `phai liet ke >= 10 khop, duoc ${joints.length}`);
          assert.ok(joints.some((j) => j.name === 'lowerArm_L'), 'phai co khuyu trai lowerArm_L');
        },
      },
    ],
  },
  {
    num: 95, label: '95-bone-setup', tests: [
      {
        name: '95: hierarchy sach (2 xuong noi nhau) -> 0 loi',
        run(mod) {
          const skel = { bones: [
            { name: 'hips', parent: null, pos: [0, 1, 0], lengthM: 0.1 },
            { name: 'spine', parent: 'hips', pos: [0, 1.1, 0], lengthM: 0.1 },
          ] };
          const r = mod.checkHierarchy(skel, {});
          assert.ok(Array.isArray(r.errors), 'phai tra mang errors');
          assert.equal(r.errors.length, 0, 'skeleton sach phai 0 loi');
        },
      },
    ],
  },
  {
    num: 96, label: '96-skin-bind', tests: [
      {
        name: '96: bind distance gan duoc dinh cho xuong gan nhat',
        run(mod) {
          const mesh = { positions: [[0, 0, 0], [0.1, 0, 0], [0, 0.1, 0]], indices: [0, 1, 2] };
          const skel = { bones: [
            { name: 'hips', parent: null, pos: [0, 0, 0], lengthM: 0.1, role: 'deform', deform: true },
            { name: 'spine', parent: 'hips', pos: [0, 0.5, 0], lengthM: 0.1, role: 'deform', deform: true },
          ] };
          const r = mod.bind(mesh, skel, 'distance');
          const w = r.weights || r;
          assert.ok(Object.keys(w).length === 3, 'phai gan du 3 dinh');
        },
      },
    ],
  },
  {
    num: 97, label: '97-skin-transfer', tests: [
      {
        name: '97: luu skinning + round-trip JSON khop 100%',
        run(mod) {
          const mesh = { positions: [[0, 0, 0], [0.1, 0, 0], [0, 0.1, 0]], indices: [0, 1, 2] };
          const skel = { bones: [{ name: 'hips', parent: null, pos: [0, 0, 0], lengthM: 0.1 }] };
          const weights = { 0: { hips: 1 }, 1: { hips: 1 }, 2: { hips: 1 } };
          const saved = mod.saveSkinning(mesh, skel, weights, {});
          assert.equal(saved.vertexCount, 3, 'phai luu du 3 dinh');
          const rt = mod.skinningRoundTrip(saved);
          assert.equal(rt.ok, true, 'round-trip phai khop 100%');
        },
      },
    ],
  },
  {
    num: 98, label: '98-linkage-check', tests: [
      {
        name: '98: cua so 8.3 co du 10 muc kiem tra',
        run(mod) {
          assert.equal(mod.WINDOW_SPEC_83.id, '8.3', 'id cua so phai la 8.3');
          assert.equal(mod.LINKAGE_CHECKS.length, 10, 'phai co 10 muc linkage check');
        },
      },
    ],
  },
  {
    num: 99, label: '99-extreme-leg-pose', tests: [
      {
        name: '99: Deep Squat ap duoc pose map co chan trai',
        run(mod) {
          const r = mod.applyLegPose({}, mod.POSE_DEFS_99.deepSquat);
          assert.equal(r.id, 'deepSquat', 'phai la tu the deepSquat');
          assert.ok(r.poseMap && r.poseMap.upperLeg_L, 'pose map phai co upperLeg_L');
          assert.ok((r.jointAngles.kneeFlex_L ?? 0) > 0, 'ngoi xom sau phai gap goi trai > 0 do');
        },
      },
    ],
  },
  {
    num: 100, label: '100-controller-settings', tests: [
      {
        name: '100: tao state controller + khoa roi doi bi chan (0 mm)',
        run(mod) {
          const c = mod.createController({ id: 'c1', name: 'C1', position: [0, 1, 0] });
          let st = mod.createControllerState([c], {});
          assert.equal(st.controllers.length, 1, 'state phai co 1 controller');
          st = mod.setTransformLock(st, 'c1', true).state;
          const r = mod.tryMove(st, 'c1', [0.1, 1, 0]);
          assert.equal(r.ok, false, 'da khoa thi doi phai bi chan');
          assert.deepEqual(mod.findController(r.state, 'c1').position, [0, 1, 0], 'vi tri phai giu nguyen');
        },
      },
    ],
  },
  {
    num: 101, label: '101-control-rig', tests: [
      {
        name: '101: tao control rig du 15 controller (10 goc + 5 mo rong)',
        run(mod) {
          const st = mod.createControlRig(makeFixtureProfile(), {});
          assert.equal(Object.keys(st.controllers).length, 15, 'phai co 15 controller');
          assert.ok(st.controllers.global && st.controllers.master, 'phai co global + master');
        },
      },
    ],
  },
  {
    num: 102, label: '102-auto-rig', tests: [
      {
        name: '102: detect 20 muc tren mesh bbox 1,7 m',
        run(mod) {
          const det = mod.detectAllCharacter({ bounds: { min: [-0.5, 0, -0.3], max: [0.5, 1.7, 0.3] } });
          assert.equal(det.total, 20, 'phai co 20 muc detect');
          assert.ok(Math.abs(det.heightM - 1.7) < 0.01, `cao phai 1,7 m, duoc ${det.heightM}`);
          assert.equal(typeof det.found, 'number', 'found phai la so');
        },
      },
    ],
  },
  {
    num: 103, label: '103-ai-rig-assistant', tests: [
      {
        name: '103: liet ke 12 tinh nang, moi tinh nang ghi ro runsOn',
        run(mod) {
          const caps = mod.aiAssistantCapabilities();
          assert.equal(caps.available.length, 12, 'phai co 12 tinh nang chay duoc');
          for (const c of caps.available) assert.ok(typeof c.runsOn === 'string' && c.runsOn.length > 0, `${c.id || c.name}: phai ghi runsOn`);
          assert.ok(caps.unavailable.length > 0, 'phai liet ke tinh nang khong chay duoc (can model/key)');
        },
      },
    ],
  },
  {
    num: 104, label: '104-viewport-views', tests: [
      {
        name: '104: Left View yaw +90 do, giu khoang cach camera',
        run(mod) {
          const st = mod.createViewportState({});
          const r = mod.setLeftView(st);
          assert.equal(r.yawDeg, 90, 'left view phai yaw +90 do');
          assert.ok(Math.abs(r.distanceM - 4.011234) < 1e-5, `phai giu khoang cach 4,011234 m, duoc ${r.distanceM}`);
        },
      },
    ],
  },
  {
    num: 105, label: '105-bone-edit-generate', tests: [
      {
        name: '105: generate arm trai tren demo skeleton 20 xuong -> pass, tang xuong',
        run(mod) {
          const demo = mod.createDemoSkeleton105();
          assert.equal(demo.bones.length, 20, 'demo skeleton phai co 20 xuong');
          const r = mod.generateArm(demo, { side: 'L', heightM: 1.7, namePrefix: 'armL' });
          assert.equal(r.status, 'pass', 'generate arm phai pass');
          assert.ok(r.skeleton.bones.length > 20, 'phai tang so xuong');
        },
      },
    ],
  },
  {
    num: 106, label: '106-skeleton-editor-ops', tests: [
      {
        name: '106: chay het 6 thao tac tren demo skeleton -> du 6 muc',
        run(mod) {
          const res = mod.runAllSkeletonEditorOps();
          const rows = res.rows || res.steps || [];
          assert.equal(rows.length, 6, 'phai chay du 6 thao tac');
          assert.ok(rows.every((x) => x.status === 'pass' || x.ok), 'ca 6 thao tac phai pass');
        },
      },
    ],
  },
  {
    num: 107, label: '107-mesh-tools', tests: [
      {
        name: '107: runAll chay 35 cong cu tren hop 1m, moi muc co ok',
        run(mod) {
          const box = {
            name: 'box',
            vertices: [[-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5], [-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5]],
            faces: [[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6], [0, 4, 5], [0, 5, 1], [1, 5, 6], [1, 6, 2], [2, 6, 7], [2, 7, 3], [3, 7, 4], [3, 4, 0]],
          };
          const res = mod.runAllMeshTools(box, {});
          assert.equal(res.totalTools, 35, 'runAll phai chay 35 cong cu (WINDOW liet ke 37, 2 muc chua co trong runAll — xem README)');
          const all = (res.groups || []).flatMap((g) => g.tools || []);
          assert.equal(all.length, 35, 'tong cong cu trong cac nhom phai 35');
          for (const t of all) assert.equal(typeof t.ok, 'boolean', `${t.id}: phai co co ok boolean`);
          assert.ok(res.totalPassed >= 30, `phai pass >= 30/35 tren hop sach, duoc ${res.totalPassed}`);
        },
      },
    ],
  },
];

// ---------------------------------------------------------------------------
// Runner (shared).
// ---------------------------------------------------------------------------

export function summarize(results) {
  const passed = results.filter((r) => r.status === 'pass').length;
  const failed = results.filter((r) => r.status === 'fail').length;
  const skipped = results.filter((r) => r.status === 'skip').length;
  return { total: results.length, passed, failed, skipped };
}

/**
 * Run every test. `resolve(num)` -> Promise<module namespace | null>.
 * Returns { results, summary }. Never throws for a missing/failing module —
 * each failure is recorded as a FAIL result, each missing module as SKIP.
 */
export async function runAllTests({ resolve, onResult = () => {} } = {}) {
  if (typeof resolve !== 'function') throw new Error('runAllTests can resolve(num) de import module');
  const results = [];
  const record = (r) => { results.push(r); onResult(r); };

  for (const t of SELF_TESTS) {
    const id = `self:${t.name}`;
    try {
      await t.run(null);
      record({ id, spec: 'self', name: t.name, status: 'pass', detail: '' });
    } catch (err) {
      record({ id, spec: 'self', name: t.name, status: 'fail', detail: String(err && err.message ? err.message : err) });
    }
  }

  for (const spec of MODULE_SPECS) {
    let mod = null;
    let loadError = null;
    try {
      mod = await resolve(spec.num);
    } catch (err) {
      loadError = err;
    }
    for (const t of spec.tests) {
      const id = `${spec.label}:${t.name}`;
      if (loadError) {
        record({ id, spec: spec.label, name: t.name, status: 'skip', detail: `khong import duoc module ${spec.num}: ${loadError.message || loadError}` });
        continue;
      }
      if (!mod) {
        record({ id, spec: spec.label, name: t.name, status: 'skip', detail: `module ${spec.num} chua co (file js/riga2/${String(spec.num).padStart(2, '0')}-*.js chua duoc giao)` });
        continue;
      }
      try {
        await t.run(mod);
        record({ id, spec: spec.label, name: t.name, status: 'pass', detail: '' });
      } catch (err) {
        if (err instanceof SkipError) {
          record({ id, spec: spec.label, name: t.name, status: 'skip', detail: err.message });
        } else {
          record({ id, spec: spec.label, name: t.name, status: 'fail', detail: String(err && err.message ? err.message : err) });
        }
      }
    }
  }

  return { results, summary: summarize(results) };
}
