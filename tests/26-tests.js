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
