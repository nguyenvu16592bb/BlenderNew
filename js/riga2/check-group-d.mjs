// check-group-d.mjs — Kiểm nhanh nhóm D (19–24). Chạy: node check-group-d.mjs
// KHÔNG tải mạng: dùng stub THREE tối thiểu + fake document tự viết.
// Import profile THẬT của các nhóm khác (03/04/05/06) để kiểm retarget/demo
// khớp tên xương thật, không dùng profile tự bịa.
import { buildBoneMap, retargetClip, retargetPose, checkLeftRight } from './19-retarget.js';
import {
  jointAngleDeg, hingeTwistDeg, travelDistance, footSlideEstimate,
  validateClip, validateProfileRig, validatePose,
} from './20-validate-deform.js';
import {
  plainClipToThreeClip, threeClipToPlain, exportGlb, validateExportedGlb,
  eulerDegToQuat, quatToEulerDeg,
} from './21-export-glb.js';
import { buildIkFkPanel, updateIkFkPanel } from './22-ui-ikfk.js';
import { buildProfilePanel, buildClipList, updateProfilePanel } from './23-ui-profiles.js';
import { buildDemoRigData, buildDemoRig, DEMO_PROFILES } from './24-demo-rigs.js';
import { PROFILE as HUMAN } from './03-profiles-human.js';
import { PROFILE as QUAD } from './04-profiles-quadruped.js';
import { PROFILE as MONSTER } from './05-profiles-monster.js';
import { CHIBI_PROFILE, REPTILE_PROFILE, SPIDER_PROFILE } from './06-profiles-nonhuman.js';

let pass = 0;
let fail = 0;
const results = [];
function check(name, cond, detail = '') {
  if (cond) { pass += 1; results.push(`PASS ${name}${detail ? ` — ${detail}` : ''}`); }
  else { fail += 1; results.push(`FAIL ${name}${detail ? ` — ${detail}` : ''}`); }
}

// ---------- Stub THREE tối thiểu (đủ cho 21 + 24) ----------
class V3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  clone() { return new V3(this.x, this.y, this.z); }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  length() { return Math.hypot(this.x, this.y, this.z); }
  normalize() { const l = this.length() || 1; this.x /= l; this.y /= l; this.z /= l; return this; }
  multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
}
class Quat {
  constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; }
  setFromEuler(e) {
    const [x, y, z, w] = eulerDegToQuat([e.x * 180 / Math.PI, e.y * 180 / Math.PI, e.z * 180 / Math.PI]);
    this.x = x; this.y = y; this.z = z; this.w = w; return this;
  }
  setFromUnitVectors(a, b) {
    const dot = a.x * b.x + a.y * b.y + a.z * b.z;
    if (dot < -0.999999) { this.x = 1; this.y = 0; this.z = 0; this.w = 0; return this; }
    const cx = a.y * b.z - a.z * b.y;
    const cy = a.z * b.x - a.x * b.z;
    const cz = a.x * b.y - a.y * b.x;
    this.x = cx; this.y = cy; this.z = cz; this.w = 1 + dot; return this;
  }
}
class Euler { constructor(x = 0, y = 0, z = 0, order = 'XYZ') { this.x = x; this.y = y; this.z = z; this.order = order; } }
class Group {
  constructor() { this.children = []; this.name = ''; this.position = new V3(); this.userData = {}; }
  add(c) { this.children.push(c); return this; }
}
class Bone extends Group { constructor() { super(); this.isBone = true; } }
class Mesh {
  constructor(geometry, material) {
    this.geometry = geometry; this.material = material; this.name = '';
    this.position = new V3(); this.quaternion = new Quat(); this.scale = new V3(1, 1, 1);
    this.children = [];
  }
  add(c) { this.children.push(c); return this; }
}
class CapsuleGeometry { constructor(r, l) { this.radius = r; this.length = l; } }
class SphereGeometry { constructor(r) { this.radius = r; } }
class MeshStandardMaterial { constructor(o) { this.opts = o; } }
class AnimationClip { constructor(name, duration, tracks) { this.name = name; this.duration = duration; this.tracks = tracks; } }
class KeyTrack { constructor(name, times, values) { this.name = name; this.times = times; this.values = values; } }
class QuaternionKeyframeTrack extends KeyTrack {}
class VectorKeyframeTrack extends KeyTrack {}
const THREE = {
  Vector3: V3, Quaternion: Quat, Euler, Group, Bone, Mesh,
  CapsuleGeometry, SphereGeometry, MeshStandardMaterial,
  AnimationClip, QuaternionKeyframeTrack, VectorKeyframeTrack,
};

function makeGlb(jsonObj) {
  const json = Buffer.from(JSON.stringify(jsonObj));
  const pad = (4 - (json.length % 4)) % 4;
  const total = 20 + json.length + pad;
  const buf = new ArrayBuffer(total);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  bytes.set([0x67, 0x6c, 0x54, 0x46], 0); // 'glTF'
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, json.length + pad, true);
  bytes.set([0x4a, 0x53, 0x4f, 0x4e], 16); // 'JSON'
  bytes.set(json, 20);
  return buf;
}
class StubExporter {
  async parseAsync(root, opts) {
    return makeGlb({
      asset: { version: '2.0' },
      scenes: [{ nodes: [0] }],
      nodes: [{ name: root.name }],
      animations: (opts.animations ?? []).map((c) => ({ name: c.name })),
    });
  }
}

// ---------- Fake document tối thiểu ----------
function makeEl(tag) {
  const el = {
    tagName: tag.toUpperCase(), children: [], style: {}, dataset: {},
    className: '', textContent: '', value: '', type: '', selected: false,
    _handlers: {},
    appendChild(c) { this.children.push(c); return c; },
    addEventListener(ev, fn) { (this._handlers[ev] ??= []).push(fn); },
    setAttribute() {},
  };
  Object.defineProperty(el, 'innerHTML', { set() { el.children = []; }, get() { return ''; } });
  return el;
}
const fakeDoc = { createElement: (t) => makeEl(t) };

// ---------- Clip giả ----------
function fakeClip(name, swing) {
  const n = 31;
  const times = Array.from({ length: n }, (_, i) => i / 30);
  const wave = (amp) => Array.from({ length: n }, (_, i) => [0, 0, amp * (0.5 + 0.5 * Math.sin((2 * Math.PI * i) / 30))]);
  const waveX = (amp) => Array.from({ length: n }, (_, i) => [amp * (0.5 + 0.5 * Math.sin((2 * Math.PI * i) / 30)), 0, 0]);
  const flat = () => Array.from({ length: n }, () => [0, 0, 0]);
  const arm = swing ? wave(60) : flat();
  const fore = swing ? wave(50) : flat();
  const hand = swing ? wave(10) : flat();
  const leg = swing ? waveX(40) : flat();
  const shin = swing ? waveX(35) : flat();
  const foot = swing ? waveX(20) : flat();
  return {
    name, duration: 1.0, fps: 30, procedural: true,
    tracks: {
      upperArm_L: { times, rotationsDeg: arm },
      lowerArm_L: { times, rotationsDeg: fore },
      hand_L: { times, rotationsDeg: hand },
      upperLeg_L: { times, rotationsDeg: leg },
      lowerLeg_L: { times, rotationsDeg: shin },
      foot_L: { times, rotationsDeg: foot },
    },
  };
}

// ================= 20: math =================
check('jointAngleDeg vuông góc = 90', Math.abs(jointAngleDeg([1, 0, 0], [0, 0, 0], [0, 1, 0]) - 90) <= 0.01,
  `got ${jointAngleDeg([1, 0, 0], [0, 0, 0], [0, 1, 0])}`);
check('jointAngleDeg thẳng hàng = 180', Math.abs(jointAngleDeg([1, 0, 0], [0, 0, 0], [-1, 0, 0]) - 180) <= 0.01);
check('hingeTwistDeg vuông góc = 90', Math.abs(hingeTwistDeg([1, 0, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1]) - 90) <= 0.01);
check('travelDistance = 2', Math.abs(travelDistance([[0, 0, 0], [1, 0, 0], [1, 1, 0]]) - 2) < 1e-9);
const slide = footSlideEstimate([[0, 0, 0], [0.1, 0, 0], [0.3, 0, 0], [0.5, 0, 0]]);
check('footSlideEstimate slideM = 0.5', Math.abs(slide.slideM - 0.5) < 1e-9 && slide.groundFrames === 4,
  `slideM=${slide.slideM} groundFrames=${slide.groundFrames}`);

// ================= 20: validateClip =================
const still = validateClip(fakeClip('Attack', false), HUMAN);
check('validateClip tay đứng yên -> FAIL limb-dead',
  still.ok === false && still.flags.some((f) => f.kind === 'limb-dead'),
  `ok=${still.ok} flags=${JSON.stringify(still.flags.map((f) => f.kind))} wrist=${still.wristTravelM}`);
const swing = validateClip(fakeClip('Attack', true), HUMAN);
check('validateClip tay vung -> PASS',
  swing.ok === true, `ok=${swing.ok} flags=${JSON.stringify(swing.flags)} wrist=${swing.wristTravelM} foot=${swing.footTravelM}`);
check('validateClip tay vung: wristTravel > 0.1m', swing.wristTravelM > 0.1, `wrist=${swing.wristTravelM}`);
const over = fakeClip('Attack', true);
over.tracks.lowerArm_L.rotationsDeg = over.tracks.lowerArm_L.rotationsDeg.map(() => [0, 0, 170]);
const overRes = validateClip(over, HUMAN);
check('validateClip khuỷu 170° > hinge -> flag hinge-limit',
  overRes.flags.some((f) => f.kind === 'hinge-limit' && f.bone === 'lowerArm_L'),
  `flags=${JSON.stringify(overRes.flags)}`);

// ================= 20: validateProfileRig / validatePose =================
const profOk = validateProfileRig(HUMAN);
check('validateProfileRig human thật -> ok', profOk.ok === true && profOk.boneCount === 21,
  `boneCount=${profOk.boneCount} errors=${JSON.stringify(profOk.errors)}`);
const badProf = validateProfileRig({
  bones: [
    { name: 'hips', parent: null, lengthM: 0.3 },
    { name: 'hips', parent: null, lengthM: 0.3 },
    { name: 'spine', parent: 'missing', lengthM: -1 },
  ],
});
check('validateProfileRig phát hiện trùng/thiếu parent/length<=0',
  badProf.ok === false && badProf.duplicateNames.includes('hips')
  && badProf.missingParents.length === 1 && badProf.badLengths.includes('spine'),
  `errors=${JSON.stringify(badProf.errors)}`);
const poseBad = validatePose({ lowerArm_L: { rotDeg: [0, 0, 170] } }, HUMAN);
check('validatePose khuỷu 170° -> fail + maxDeviationDeg = 25',
  poseBad.ok === false && Math.abs(poseBad.maxDeviationDeg - 25) < 0.01,
  `maxDev=${poseBad.maxDeviationDeg}`);
const poseOk = validatePose({ lowerArm_L: { rotDeg: [0, 0, 60] } }, HUMAN);
check('validatePose khuỷu 60° -> ok', poseOk.ok === true);

// ================= 19: retarget (profile THẬT) =================
const hm = buildBoneMap(HUMAN, MONSTER);
check('retarget human->monster: coreUnmappedSrc = 0',
  hm.coreUnmappedSrc.length === 0, `coreUnmappedSrc=${JSON.stringify(hm.coreUnmappedSrc)}`);
check('retarget human->monster: coreUnmappedDst = 0',
  hm.coreUnmappedDst.length === 0, `coreUnmappedDst=${JSON.stringify(hm.coreUnmappedDst)}`);
check('retarget human->monster: scale = 2.4/1.8 = 1.333 kẹp 0.5..2',
  Math.abs(hm.scale - 4 / 3) < 1e-9, `scale=${hm.scale}`);
const hq = buildBoneMap(HUMAN, QUAD);
check('retarget human->quadruped: coreUnmappedSrc = 0',
  hq.coreUnmappedSrc.length === 0,
  `coreUnmappedSrc=${JSON.stringify(hq.coreUnmappedSrc)} absorbed=${JSON.stringify(hq.absorbedSrc)}`);
check('retarget human->quadruped: coreUnmappedDst = 0',
  hq.coreUnmappedDst.length === 0, `coreUnmappedDst=${JSON.stringify(hq.coreUnmappedDst)}`);
check('retarget human->quadruped: tay -> chân trước',
  hq.map.upperArm_L === 'frontUpperLeg_L' && hq.map.hand_L === 'frontFoot_L'
  && hq.map.upperLeg_L === 'hindUpperLeg_L' && hq.map.foot_L === 'hindFoot_L',
  `map=${JSON.stringify({ uA: hq.map.upperArm_L, hand: hq.map.hand_L, uL: hq.map.upperLeg_L, foot: hq.map.foot_L })}`);
check('retarget human->quadruped: shoulder absorbed, không tính core',
  hq.absorbedSrc.includes('shoulder_L') && hq.absorbedSrc.includes('shoulder_R'));
check('checkLeftRight map đúng -> ok', checkLeftRight(hm).ok === true
  && checkLeftRight(hq).ok === true);
const swapped = checkLeftRight({ upperArm_L: 'upperArm_R', upperArm_R: 'upperArm_L', hips: 'hips' });
check('checkLeftRight phát hiện map đảo cố tình',
  swapped.ok === false && swapped.swapped.length === 2,
  `swapped=${JSON.stringify(swapped.swapped)}`);
const rtClip = retargetClip(fakeClip('Attack', true), HUMAN, MONSTER);
check('retargetClip human->monster đổi tên track',
  !!rtClip.tracks.upperArm_L && rtClip.retarget.to === 'monster',
  `tracks=${Object.keys(rtClip.tracks).join(',')}`);
const srcVal7 = fakeClip('Attack', true).tracks.upperArm_L.rotationsDeg[7][2];
const expected7 = srcVal7 * (hm.scales.upperArm_L ?? hm.scale);
check('retargetClip scale biên độ theo tỉ lệ xương',
  Math.abs(rtClip.tracks.upperArm_L.rotationsDeg[7][2] - expected7) < 1e-9,
  `got=${rtClip.tracks.upperArm_L.rotationsDeg[7][2].toFixed(3)} expected=${expected7.toFixed(3)} (src=${srcVal7.toFixed(3)} scale=${hm.scales.upperArm_L})`);
const rtPose = retargetPose({ upperArm_L: { rotDeg: [0, 0, 30] } }, hq);
check('retargetPose human->quadruped đổi tên + scale',
  rtPose.frontUpperLeg_L && Math.abs(rtPose.frontUpperLeg_L.rotDeg[2] - 30 * (hq.scales.upperArm_L ?? 1)) < 1e-9,
  `pose=${JSON.stringify(rtPose)}`);

// ================= 21: clip <-> THREE + export =================
const plain = {
  name: 'Wave', duration: 1.0, fps: 30, procedural: true,
  tracks: {
    hips: { times: [0, 0.5, 1.0], positions: [[0, 1.05, 0], [0, 1.06, 0], [0, 1.05, 0]] },
    upperArm_L: { times: [0, 0.5, 1.0], rotationsDeg: [[0, 0, 0], [10, 20, 30], [-15, 0, 60]] },
  },
};
const threeClip = plainClipToThreeClip(THREE, plain);
check('plainClipToThreeClip tạo 2 track', threeClip.tracks.length === 2
  && threeClip.tracks.some((t) => t.name === '.upperArm_L.quaternion'),
  `tracks=${threeClip.tracks.map((t) => t.name).join(',')}`);
const back = threeClipToPlain(threeClip);
let maxErr = 0;
for (const bone of ['upperArm_L']) {
  plain.tracks[bone].rotationsDeg.forEach((e, i) => {
    e.forEach((v, j) => { maxErr = Math.max(maxErr, Math.abs(v - back.tracks[bone].rotationsDeg[i][j])); });
  });
}
check('plainClipToThreeClip roundtrip sai < 0.5°', maxErr < 0.5, `maxErr=${maxErr.toFixed(4)}°`);
check('threeClipToPlain giữ positions hips', back.tracks.hips.positions.length === 3
  && Math.abs(back.tracks.hips.positions[1][1] - 1.06) < 1e-9);
const root = buildDemoRig(THREE, 'human');
const glbBuf = await exportGlb(THREE, StubExporter, root, [threeClip]);
const glbCheck = validateExportedGlb(glbBuf);
check('exportGlb trả ArrayBuffer GLB hợp lệ', glbBuf instanceof ArrayBuffer && glbCheck.ok,
  `version=${glbCheck.version} length=${glbCheck.length}`);
const badGlb = validateExportedGlb(makeGlb({ asset: { version: '2.0' } }).slice(0, 10));
check('validateExportedGlb buffer ngắn -> !ok', badGlb.ok === false);
const badMagic = new Uint8Array(makeGlb({ asset: { version: '2.0' } }));
badMagic[0] = 0x58;
check('validateExportedGlb magic sai -> !ok', validateExportedGlb(badMagic.buffer).ok === false);
let threw = false;
try { await exportGlb(THREE, { parseAsync: async () => ({}) }, root, []); } catch { threw = true; }
check('exportGlb exporter trả JSON thay vì ArrayBuffer -> throw', threw === true);

// ================= 24: demo rigs =================
check('DEMO_PROFILES đủ 6 plan', DEMO_PROFILES.length === 6, `ids=${DEMO_PROFILES.map((p) => p.id).join(',')}`);
function nameSet(bones) { return new Set(bones.map((b) => b.name)); }
function setEq(a, b) { return a.size === b.size && [...a].every((x) => b.has(x)); }
const demoQuad = buildDemoRigData('quadruped');
check('demo quadruped tên xương = profile thật 04',
  setEq(nameSet(demoQuad.bones), nameSet(QUAD.bones)),
  `demo=${demoQuad.bones.length} real=${QUAD.bones.length}`);
const demoMonster = buildDemoRigData('monster');
check('demo monster tên xương = profile thật 05',
  setEq(nameSet(demoMonster.bones), nameSet(MONSTER.bones)),
  `demo=${demoMonster.bones.length} real=${MONSTER.bones.length}`);
const demoHuman = buildDemoRigData('human');
check('demo human tên xương = profile thật 03',
  setEq(nameSet(demoHuman.bones), nameSet(HUMAN.bones)),
  `demo=${demoHuman.bones.length} real=${HUMAN.bones.length}`);
check('demo chibi tên xương = profile thật 06',
  setEq(nameSet(buildDemoRigData('chibi').bones), nameSet(CHIBI_PROFILE.bones)));
check('demo reptile tên xương = profile thật 06',
  setEq(nameSet(buildDemoRigData('reptile').bones), nameSet(REPTILE_PROFILE.bones)));
check('demo spider tên xương = profile thật 06',
  setEq(nameSet(buildDemoRigData('spider').bones), nameSet(SPIDER_PROFILE.bones)));
check('buildDemoRigData id lạ -> null', buildDemoRigData('nope') === null);
check('buildDemoRig human: root Group + đủ Bone',
  root && root.name === 'RIGA_Demo_Human' && root.userData.boneCount === 21
  && Object.keys(root.userData.bones).length === 21,
  `boneCount=${root.userData.boneCount} segments=${root.userData.segmentCount}`);
let meshCount = 0;
(function walk(o) {
  if (o instanceof Mesh) meshCount += 1;
  (o.children ?? []).forEach(walk);
})(root);
check('buildDemoRig human có capsule/sphere mesh', meshCount > 20, `meshes=${meshCount}`);
for (const id of ['quadruped', 'monster', 'chibi', 'reptile', 'spider']) {
  const r = buildDemoRig(THREE, id);
  check(`buildDemoRig ${id} dựng được`, !!r && r.userData.boneCount === buildDemoRigData(id).bones.length,
    `bones=${r?.userData?.boneCount}`);
}
check('buildDemoRig id lạ -> null', buildDemoRig(THREE, 'nope') === null);

// ================= 22/23: UI (fake DOM) =================
let blendSeen = null;
let switchSeen = null;
let snapSeen = false;
const ikPanel = buildIkFkPanel(fakeDoc, { ikFkBlend: 0.25, mode: 'IK', selectedTarget: 'hand_L' },
  { onBlend: (v) => { blendSeen = v; }, onSwitchIkFk: (m) => { switchSeen = m; }, onSnapFkFromIk: () => { snapSeen = true; } });
check('buildIkFkPanel tạo panel có slider 0.25', !!ikPanel && ikPanel._riga.slider.value === '0.25',
  `slider=${ikPanel?._riga?.slider?.value}`);
check('buildIkFkPanel target label = hand_L', ikPanel._riga.targetLabel.textContent.includes('hand_L'));
updateIkFkPanel(ikPanel, { ikFkBlend: 0.8, mode: 'FK', selectedTarget: 'foot_R' });
check('updateIkFkPanel đổi slider/mode/target', ikPanel._riga.slider.value === '0.8'
  && ikPanel._riga.mode === 'FK' && ikPanel._riga.targetLabel.textContent.includes('foot_R'));
ikPanel._riga.slider._handlers.input[0]();
check('buildIkFkPanel slider input gọi onBlend (defensive, không throw)', blendSeen === 0.8, `blendSeen=${blendSeen}`);
ikPanel._riga.switchBtn._handlers.click[0]();
check('buildIkFkPanel nút switch gọi onSwitchIkFk', switchSeen === 'IK', `switchSeen=${switchSeen}`);
ikPanel._riga.snapBtn._handlers.click[0]();
check('buildIkFkPanel nút snap gọi onSnapFkFromIk', snapSeen === true);
check('buildIkFkPanel document thiếu -> null', buildIkFkPanel(null, {}, {}) === null);
let noThrow = true;
try { updateIkFkPanel(null, {}); updateIkFkPanel({}, {}); } catch { noThrow = false; }
check('updateIkFkPanel(null) no-op không throw', noThrow);

const profiles = DEMO_PROFILES.map((p) => ({
  ...p, boneCount: p.boneCount, clips: p.clips, label: p.label,
}));
let planSeen = null;
let clipSeen = null;
let played = false;
const profPanel = buildProfilePanel(fakeDoc, profiles,
  { onSelectPlan: (id) => { planSeen = id; }, onSelectClip: (n) => { clipSeen = n; }, onPlay: () => { played = true; }, onStop: () => {} });
check('buildProfilePanel tạo panel, info có Human + 21 xương',
  !!profPanel && profPanel._riga.info.textContent.includes('Human') && profPanel._riga.info.textContent.includes('21'),
  `info=${profPanel?._riga?.info?.textContent}`);
profPanel._riga.planSelect._handlers.change[0]();
check('buildProfilePanel change plan không throw', planSeen === 'human' || planSeen === null, `planSeen=${planSeen}`);
updateProfilePanel(profPanel, { profileId: 'monster', clipName: 'Attack', playing: true });
check('updateProfilePanel đổi plan monster + clip Attack',
  profPanel._riga.currentPlan === 'monster' && profPanel._riga.currentClip === 'Attack'
  && profPanel._riga.info.textContent.includes('Monster'),
  `info=${profPanel._riga.info.textContent}`);
profPanel._riga.playBtn._handlers.click[0]();
check('buildProfilePanel nút Phát gọi onPlay', played === true);
let clipPicked = null;
const clipList = buildClipList(fakeDoc, ['Idle', 'Walk', 'Attack'], (n) => { clipPicked = n; });
check('buildClipList tạo 3 mục', !!clipList && clipList.children.length === 3);
clipList.children[2].children[0]._handlers.click[0]();
check('buildClipList click gọi onSelect(Attack)', clipPicked === 'Attack');
check('buildProfilePanel document thiếu -> null', buildProfilePanel(null, [], {}) === null);
noThrow = true;
try { updateProfilePanel(null, {}); updateProfilePanel({}, {}); } catch { noThrow = false; }
check('updateProfilePanel(null) no-op không throw', noThrow);

console.log(results.join('\n'));
console.log(`\nTOTAL: ${pass} PASS / ${fail} FAIL`);
process.exit(fail ? 1 : 0);
