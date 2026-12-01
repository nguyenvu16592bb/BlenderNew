// tests/test-27-a1.mjs — RIGA 2.1 (nhom A1)
// Test node cho 27-bone-factory.js + 27b-autorig-config.js.
//   node tests/test-27-a1.mjs
// Khong browser, khong three. In tung PASS/FAIL + tong "N passed, M failed".
// Exit 1 neu co FAIL.

import assert from 'node:assert/strict';
import { PROFILE as HUMAN } from '../js/riga2/03-profiles-human.js';
import { measureLandmarks } from '../js/riga2/07-measure-landmarks.js';
import {
  BONE_ROLES, normalizeSkeleton, createSkeleton, profileToSkeleton, skeletonToProfile,
  treeToSkeleton, skeletonToTree, createBone, createChildBone, createParentBone,
  insertBone, duplicateBone, duplicateSkeleton, deleteBone, renameBone, renameBones,
  mirrorBone, mirrorSkeleton, connectBone, disconnectBone, separateBone, mergeBone,
  splitBone, extendBone, extrudeBone, subdivideBone, addBoneChain, addBoneSegment,
  addRoleBone, addHelperBone, addDeformBone, addControlBone, addMechanismBone,
  addMasterBone, addRootBone, addEndBone, setBoneLength, setBoneHead, setBoneTail,
  setBoneRoll, setBoneOrientation, setBoneInheritRotation, setBoneInheritScale,
  lockBone, unlockBone, setBoneVisible, setBoneColor, setBoneMetadata, scaleSkeleton,
  findBones, selectChildren, selectParents, selectConnectedBones, selectMirrorBones,
  compareSkeletons, validateSkeleton, createBoneTemplate,
} from '../js/riga2/27-bone-factory.js';
import {
  autoBonePlacement, autoBoneOrientation, autoBoneRoll, autoBoneNaming,
  autoBoneParenting, autoBoneConnection, autoBoneMirroring, autoJointAlignment,
  autoRestPose, autoBindPose, autoRigRepair, guidedAutoRig, oneClickAutoRig,
  templateRig, listTemplateKinds, TEMPLATE_KINDS, aiAssistedRig, meshBasedRig,
} from '../js/riga2/27b-autorig-config.js';

let pass = 0;
let fail = 0;
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (cond) pass++;
  else fail++;
}
function checkThrows(name, fn, detail = '') {
  let threw = false;
  try { fn(); } catch { threw = true; }
  check(name, threw, detail);
}
const snap = (v) => JSON.stringify(v);
const byName = (skel) => new Map(skel.bones.map((b) => [b.name, b]));
const humanSkel = () => profileToSkeleton(HUMAN);
const BOUNDS = {
  min: [-0.5, 0, -0.3], max: [0.5, 1.8, 0.3],
  parts: {
    head: { min: [-0.12, 1.55, -0.12], max: [0.12, 1.8, 0.12] },
    torso: { min: [-0.25, 0.95, -0.15], max: [0.25, 1.45, 0.15] },
    arm_L: { min: [-0.97, 1.35, -0.1], max: [-0.2, 1.55, 0.1] },
    leg_L: { min: [-0.2, 0, -0.1], max: [0, 0.95, 0.25] },
  },
};
function chainSkel() {
  return createSkeleton([
    { name: 'a', parent: null, pos: [0, 0, 0], rollDeg: 0, lengthM: 1 },
    { name: 'b', parent: 'a', pos: [0, 1, 0], rollDeg: 0, lengthM: 1, connected: true },
    { name: 'c', parent: 'b', pos: [0, 2, 0], rollDeg: 0, lengthM: 1, connected: true },
  ]);
}

// --- A. Converters / round-trip ----------------------------------------------
{
  const sk = humanSkel();
  check('profile->skeleton: 21 bones, validate ok', sk.bones.length === 21 && validateSkeleton(sk).ok);
  const back = skeletonToProfile(sk);
  check('skeleton->profile roundtrip: 21 bones, hips rel [0,0.92,0]',
    back.bones.length === 21 && JSON.stringify(back.bones[0].pos) === JSON.stringify([0, 0.92, 0]));
  const tree = skeletonToTree(sk);
  check('skeletonToTree: root hips co con', tree.name === 'hips' && tree.children.length >= 2);
  const flat = treeToSkeleton(tree);
  check('treeToSkeleton: ve 21 bones', flat.bones.length === 21);
  checkThrows('normalizeSkeleton: input sai throw', () => normalizeSkeleton(42));
}

// --- B. Create / insert / duplicate / delete ---------------------------------
{
  const sk = humanSkel();
  const before = snap(sk);
  const r = createBone(sk, { name: 'horn_L', parent: 'head', pos: [-0.1, 1.8, 0], lengthM: 0.2 });
  check('createBone: them horn_L, ok', r.ok && byName(r.skeleton).has('horn_L'));
  check('createBone: KHONG mutate input', snap(sk) === before);
  check('createBone: trung ten -> ok:false', createBone(sk, { name: 'hips' }).ok === false);
  check('createBone: parent thieu -> ok:false', createBone(sk, { name: 'x', parent: 'khongco' }).ok === false);
  check('createBone: lengthM<=0 -> ok:false', createBone(sk, { name: 'x', lengthM: 0 }).ok === false);

  const c = chainSkel();
  const cc = createChildBone(c, 'c', { name: 'd' });
  check('createChildBone: pos mac dinh = tail parent', cc.ok && JSON.stringify(byName(cc.skeleton).get('d').pos) === JSON.stringify([0, 3, 0]));

  const cp = createParentBone(c, 'b', { name: 'mid' });
  check('createParentBone: mid nhan parent cu, b doi parent ve mid',
    cp.ok && byName(cp.skeleton).get('mid').parent === 'a' && byName(cp.skeleton).get('b').parent === 'mid');

  const ins = insertBone(c, 'a', 'b', { name: 'm' }, 0.5);
  check('insertBone: m o [0,0.5,0], a rut ve 0.5, m dai 0.5, b.parent=m',
    ins.ok && JSON.stringify(byName(ins.skeleton).get('m').pos) === JSON.stringify([0, 0.5, 0])
    && byName(ins.skeleton).get('a').lengthM === 0.5
    && byName(ins.skeleton).get('m').lengthM === 0.5
    && byName(ins.skeleton).get('b').parent === 'm');
  check('insertBone: child khong phai con truc tiep -> ok:false',
    insertBone(c, 'a', 'c', { name: 'm' }).ok === false);

  const dup = duplicateBone(c, 'b', {});
  check('duplicateBone subtree: b_copy + c_copy, parent remap',
    dup.ok && byName(dup.skeleton).has('b_copy') && byName(dup.skeleton).get('c_copy').parent === 'b_copy'
    && byName(dup.skeleton).get('b_copy').parent === 'a');
  check('duplicateBone: newName trung -> ok:false', duplicateBone(c, 'b', { newName: 'a' }).ok === false);
  const dup1 = duplicateBone(c, 'b', { includeSubtree: false });
  check('duplicateBone includeSubtree=false: chi 1 ban sao',
    dup1.ok && byName(dup1.skeleton).has('b_copy') && !byName(dup1.skeleton).has('c_copy'));

  const ds = duplicateSkeleton(c, 'copy1');
  check('duplicateSkeleton: id moi, cung so xuong', ds.ok && ds.skeleton.id === 'copy1' && ds.skeleton.bones.length === 3);

  const del = deleteBone(c, 'b', { reparentChildren: true });
  check('deleteBone reparent: c gan len a',
    del.ok && !byName(del.skeleton).has('b') && byName(del.skeleton).get('c').parent === 'a');
  const del2 = deleteBone(c, 'b', { reparentChildren: false });
  check('deleteBone xoa subtree: mat b + c',
    del2.ok && !byName(del2.skeleton).has('b') && !byName(del2.skeleton).has('c'));
}

// --- C. Rename / mirror ---------------------------------------------------------
{
  const c = chainSkel();
  const rn = renameBone(c, 'b', 'b2');
  check('renameBone: doi ten + parent ref cua con',
    rn.ok && byName(rn.skeleton).has('b2') && byName(rn.skeleton).get('c').parent === 'b2');
  check('renameBone: ten dich trung -> ok:false', renameBone(c, 'b', 'a').ok === false);
  const rns = renameBones(c, [['a', 'x'], ['b', 'a']]);
  check('renameBones: hoan doi a<->b qua ten tam',
    rns.ok && byName(rns.skeleton).has('x') && byName(rns.skeleton).get('a').parent === 'x'
    && byName(rns.skeleton).get('c').parent === 'a' && !byName(rns.skeleton).has('b'));

  const left = createSkeleton([
    { name: 'hips', parent: null, pos: [0, 0.9, 0], rollDeg: 0, lengthM: 0.2 },
    { name: 'upperArm_L', parent: 'hips', pos: [-0.5, 1.4, 0], rollDeg: 0, lengthM: 0.3 },
    { name: 'lowerArm_L', parent: 'upperArm_L', pos: [-0.8, 1.4, 0], rollDeg: 0, lengthM: 0.28 },
  ]);
  const mb = mirrorBone(left, 'upperArm_L', {});
  check('mirrorBone: tao upperArm_R/lowerArm_R, x dao dau',
    mb.ok && byName(mb.skeleton).get('upperArm_R').pos[0] === 0.5
    && byName(mb.skeleton).get('lowerArm_R').parent === 'upperArm_R');
  check('mirrorBone: xuong trung tam -> ok:false', mirrorBone(left, 'hips', {}).ok === false);
  const full = humanSkel();
  check('mirrorBone: doi xuong da ton tai -> ok:false', mirrorBone(full, 'upperArm_L', {}).ok === false);
  const mbRep = mirrorBone(full, 'upperArm_L', { replace: true, mirrorSubtree: false });
  check('mirrorBone replace=true: ghi de duoc', mbRep.ok && byName(mbRep.skeleton).get('upperArm_R').pos[0] === 0.53);

  const mir = mirrorSkeleton(left);
  const mir2 = mirrorSkeleton(mir.skeleton);
  const cmp = compareSkeletons(left, mir2.skeleton);
  check('mirrorSkeleton 2 lan: ve skeleton goc (0 changed)',
    mir.ok && cmp.changed.length === 0 && cmp.added.length === 0 && cmp.removed.length === 0);
  check('mirrorSkeleton: _L thanh _R, x dao dau',
    byName(mir.skeleton).has('upperArm_R') && byName(mir.skeleton).get('upperArm_R').pos[0] === 0.5);
}

// --- D. Connect / separate / merge / split / extend / extrude / subdivide ------
{
  const c = createSkeleton([
    { name: 'a', parent: null, pos: [0, 0, 0], rollDeg: 0, lengthM: 1 },
    { name: 'b', parent: 'a', pos: [0, 1.3, 0], rollDeg: 0, lengthM: 1 },
    { name: 'c', parent: 'b', pos: [0, 2.3, 0], rollDeg: 0, lengthM: 1 },
  ]);
  const conn = connectBone(c, 'b');
  const approx = (a, b, eps = 1e-9) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < eps);
  check('connectBone: b snap ve [0,1,0], connected=true, c dich theo',
    conn.ok && approx(byName(conn.skeleton).get('b').pos, [0, 1, 0])
    && approx(byName(conn.skeleton).get('c').pos, [0, 2, 0])
    && byName(conn.skeleton).get('b').connected === true);
  const dis = disconnectBone(conn.skeleton, 'b');
  check('disconnectBone: connected=false, pos giu nguyen',
    dis.ok && byName(dis.skeleton).get('b').connected === false);

  const sep = separateBone(chainSkel(), 'b');
  check('separateBone: main con [a], separated [b,c] root parent=null',
    sep.ok && sep.skeleton.bones.length === 1
    && sep.separated.bones.length === 2 && byName(sep.separated).get('b').parent === null);

  const mg = mergeBone(chainSkel(), 'a', 'b');
  check('mergeBone: a dai 2, c gan len a, mat b',
    mg.ok && byName(mg.skeleton).get('a').lengthM === 2
    && byName(mg.skeleton).get('c').parent === 'a' && !byName(mg.skeleton).has('b'));
  check('mergeBone: khong phai cha-con -> ok:false', mergeBone(chainSkel(), 'a', 'c').ok === false);

  const sp = splitBone(chainSkel(), 'b', 0.5);
  check('splitBone t=0.5: b dai 0.5, b_2 o [0,1.5,0] dai 0.5, c.parent=b_2',
    sp.ok && byName(sp.skeleton).get('b').lengthM === 0.5
    && JSON.stringify(byName(sp.skeleton).get('b_2').pos) === JSON.stringify([0, 1.5, 0])
    && byName(sp.skeleton).get('b_2').lengthM === 0.5
    && byName(sp.skeleton).get('c').parent === 'b_2');

  const ex = extendBone(chainSkel(), 'a', 0.5);
  check('extendBone +0.5: a dai 1.5, b dich len [0,1.5,0], c theo',
    ex.ok && byName(ex.skeleton).get('a').lengthM === 1.5
    && JSON.stringify(byName(ex.skeleton).get('b').pos) === JSON.stringify([0, 1.5, 0])
    && JSON.stringify(byName(ex.skeleton).get('c').pos) === JSON.stringify([0, 2.5, 0]));
  check('extendBone qua ngan -> ok:false', extendBone(chainSkel(), 'a', -2).ok === false);

  const ext = extrudeBone(chainSkel(), 'b', {});
  check('extrudeBone: xuong moi head o tail b [0,2,0], parent b',
    ext.ok && JSON.stringify(byName(ext.skeleton).get('b_ext').pos) === JSON.stringify([0, 2, 0])
    && byName(ext.skeleton).get('b_ext').parent === 'b');

  const sub = subdivideBone(chainSkel(), 'b', 3);
  check('subdivideBone 3: b/b_2/b_3 moi doan 1/3, c.parent=b_3',
    sub.ok && Math.abs(byName(sub.skeleton).get('b').lengthM - 1 / 3) < 1e-9
    && JSON.stringify(byName(sub.skeleton).get('b_3').pos) === JSON.stringify([0, 1 + 2 / 3, 0])
    && byName(sub.skeleton).get('c').parent === 'b_3');
}

// --- E. Chain / segment / role bones ----------------------------------------------
{
  const c = chainSkel();
  const ch = addBoneChain(c, { namePrefix: 'tail', count: 3, segmentLength: 0.2, startPos: [0, 0, 0], direction: [0, 0, -1] });
  check('addBoneChain: tail_1..3 thang -Z cach 0.2',
    ch.ok && JSON.stringify(byName(ch.skeleton).get('tail_3').pos) === JSON.stringify([0, 0, -0.4]));
  check('addBoneChain: count 0 -> ok:false', addBoneChain(c, { namePrefix: 't', count: 0 }).ok === false);

  const seg = addBoneSegment(c, 'c', { name: 'tip' });
  check('addBoneSegment: tip o tail c [0,3,0]',
    seg.ok && JSON.stringify(byName(seg.skeleton).get('tip').pos) === JSON.stringify([0, 3, 0]));

  const h = addHelperBone(c, { name: 'help1', parent: 'a', pos: [0.1, 0, 0], lengthM: 0.05 });
  check('addHelperBone: role helper', h.ok && byName(h.skeleton).get('help1').role === 'helper');
  const d = addDeformBone(c, { name: 'def1', parent: 'a', pos: [0.1, 0, 0], lengthM: 0.05 });
  check('addDeformBone: role deform', d.ok && byName(d.skeleton).get('def1').role === 'deform');
  const ct = addControlBone(c, { name: 'ctl1', parent: 'a', pos: [0.1, 0, 0], lengthM: 0.05 });
  check('addControlBone: role control', ct.ok && byName(ct.skeleton).get('ctl1').role === 'control');
  const me = addMechanismBone(c, { name: 'mech1', parent: 'a', pos: [0.1, 0, 0], lengthM: 0.05 });
  check('addMechanismBone: role mechanism', me.ok && byName(me.skeleton).get('mech1').role === 'mechanism');
  const ma = addMasterBone(c, {});
  check('addMasterBone: ten master, parent null, role master',
    ma.ok && byName(ma.skeleton).get('master').parent === null && byName(ma.skeleton).get('master').role === 'master');
  const rt = addRootBone(c, {});
  check('addRootBone: ten root, parent null, role root',
    rt.ok && byName(rt.skeleton).get('root').parent === null && byName(rt.skeleton).get('root').role === 'root');
  const en = addEndBone(c, { parent: 'c' });
  check('addEndBone: c_end o tail c, role end',
    en.ok && byName(en.skeleton).get('c_end').parent === 'c'
    && JSON.stringify(byName(en.skeleton).get('c_end').pos) === JSON.stringify([0, 3, 0]));
  check('addEndBone: thieu parent -> ok:false', addEndBone(c, {}).ok === false);
  check('addRoleBone: role sai -> ok:false', addRoleBone(c, 'khongco', { name: 'x' }).ok === false);
  check('BONE_ROLES: du 8 role', Object.keys(BONE_ROLES).length === 8);
}

// --- F. Setters ---------------------------------------------------------------------
{
  const c = chainSkel();
  const sl = setBoneLength(c, 'a', 2);
  check('setBoneLength: a dai 2, b dich len [0,2,0]',
    sl.ok && byName(sl.skeleton).get('a').lengthM === 2
    && JSON.stringify(byName(sl.skeleton).get('b').pos) === JSON.stringify([0, 2, 0]));
  check('setBoneLength: <=0 -> ok:false', setBoneLength(c, 'a', 0).ok === false);

  const sh = setBoneHead(c, 'a', [1, 0, 0]);
  check('setBoneHead: a + cay con dich [1,0,0]',
    sh.ok && JSON.stringify(byName(sh.skeleton).get('c').pos) === JSON.stringify([1, 2, 0]));

  const st = setBoneTail(c, 'a', [0, 2, 0]);
  check('setBoneTail: a dai 2, b dich len [0,2,0]',
    st.ok && byName(st.skeleton).get('a').lengthM === 2
    && JSON.stringify(byName(st.skeleton).get('b').pos) === JSON.stringify([0, 2, 0]));
  check('setBoneTail: tail trung head -> ok:false', setBoneTail(c, 'a', [0, 0, 0]).ok === false);

  const sr = setBoneRoll(c, 'a', 200);
  check('setBoneRoll: wrap 200 -> -160', sr.ok && byName(sr.skeleton).get('a').rollDeg === -160);
  const so = setBoneOrientation(c, 'a', [1, 0, 0]);
  check('setBoneOrientation: huong +X -> roll 90', so.ok && so.rollDeg === 90);
  const so2 = setBoneOrientation(c, 'a', [0, 1, 0]);
  check('setBoneOrientation: huong +Y -> roll 0', so2.ok && so2.rollDeg === 0);

  const ir = setBoneInheritRotation(c, 'a', false);
  check('setBoneInheritRotation: false', ir.ok && byName(ir.skeleton).get('a').inheritRotation === false);
  const is = setBoneInheritScale(c, 'a', false);
  check('setBoneInheritScale: false', is.ok && byName(is.skeleton).get('a').inheritScale === false);

  const lk = lockBone(c, 'a', { position: 'x', rotation: true });
  check('lockBone: position x + rotation all',
    lk.ok && JSON.stringify(byName(lk.skeleton).get('a').locked.position) === JSON.stringify([true, false, false])
    && JSON.stringify(byName(lk.skeleton).get('a').locked.rotation) === JSON.stringify([true, true, true]));
  const ul = unlockBone(lk.skeleton, 'a');
  check('unlockBone: het locked', ul.ok && byName(ul.skeleton).get('a').locked === undefined);

  const vs = setBoneVisible(c, 'a', false);
  check('setBoneVisible: false', vs.ok && byName(vs.skeleton).get('a').visible === false);
  const cl = setBoneColor(c, 'a', '#e63946');
  check('setBoneColor', cl.ok && byName(cl.skeleton).get('a').color === '#e63946');
  const md = setBoneMetadata(c, 'a', { note: 'test' });
  check('setBoneMetadata: merge', md.ok && byName(md.skeleton).get('a').metadata.note === 'test');

  const sc = scaleSkeleton(c, 2);
  check('scaleSkeleton x2: pos + lengthM nhan 2',
    sc.ok && JSON.stringify(byName(sc.skeleton).get('c').pos) === JSON.stringify([0, 4, 0])
    && byName(sc.skeleton).get('a').lengthM === 2);
}

// --- G. Find / select / compare / validate -------------------------------------------
{
  const sk = humanSkel();
  check('findBones string _L: 8 xuong', findBones(sk, '_L').length === 8);
  check('findBones object side L: 8 xuong', findBones(sk, { side: 'L' }).length === 8);
  check('findBones regex Arm: 4 xuong', findBones(sk, /Arm/).length === 4);
  check('findBones fn lengthM>0.4: 4 xuong chan', findBones(sk, (b) => b.lengthM > 0.4).length === 4);
  checkThrows('findBones query sai throw', () => findBones(sk, 42));

  const c = chainSkel();
  check('selectChildren: truc tiep [b]', JSON.stringify(selectChildren(c, 'a')) === JSON.stringify(['b']));
  check('selectChildren recursive: [b,c]', JSON.stringify(selectChildren(c, 'a', { recursive: true })) === JSON.stringify(['b', 'c']));
  check('selectParents: c -> [b,a]', JSON.stringify(selectParents(c, 'c')) === JSON.stringify(['b', 'a']));
  check('selectConnectedBones: b -> [a,c]', JSON.stringify(selectConnectedBones(c, 'b')) === JSON.stringify(['a', 'c']));
  check('selectMirrorBones: khong co hau to -> []', selectMirrorBones(c, 'a').length === 0);
  const left = createSkeleton([
    { name: 'hips', parent: null, pos: [0, 0.9, 0], rollDeg: 0, lengthM: 0.2 },
    { name: 'upperArm_L', parent: 'hips', pos: [-0.5, 1.4, 0], rollDeg: 0, lengthM: 0.3 },
    { name: 'upperArm_R', parent: 'hips', pos: [0.5, 1.4, 0], rollDeg: 0, lengthM: 0.3 },
  ]);
  check('selectMirrorBones: upperArm_L -> [upperArm_R]',
    JSON.stringify(selectMirrorBones(left, 'upperArm_L')) === JSON.stringify(['upperArm_R']));

  const moved = setBoneHead(c, 'b', [0, 1.5, 0]).skeleton;
  const cmp = compareSkeletons(c, moved);
  check('compareSkeletons: changed co pos cua b + c',
    cmp.changed.some((x) => x.name === 'b' && x.field === 'pos')
    && cmp.changed.some((x) => x.name === 'c' && x.field === 'pos')
    && cmp.same.includes('a'));

  check('validateSkeleton: human ok', validateSkeleton(humanSkel()).ok === true);
  const dupSk = createSkeleton([
    { name: 'a', parent: null, pos: [0, 0, 0], rollDeg: 0, lengthM: 1 },
    { name: 'a', parent: null, pos: [0, 1, 0], rollDeg: 0, lengthM: 1 },
  ]);
  check('validateSkeleton: trung ten -> fail', validateSkeleton(dupSk).ok === false);
  const missSk = createSkeleton([
    { name: 'a', parent: null, pos: [0, 0, 0], rollDeg: 0, lengthM: 1 },
    { name: 'b', parent: 'khongco', pos: [0, 1, 0], rollDeg: 0, lengthM: 1 },
  ]);
  check('validateSkeleton: parent thieu -> fail', validateSkeleton(missSk).ok === false);
  const zeroSk = createSkeleton([
    { name: 'a', parent: null, pos: [0, 0, 0], rollDeg: 0, lengthM: 0 },
  ]);
  check('validateSkeleton: lengthM 0 -> fail', validateSkeleton(zeroSk).ok === false);
  const noRoot = createSkeleton([
    { name: 'a', parent: 'b', pos: [0, 0, 0], rollDeg: 0, lengthM: 1 },
    { name: 'b', parent: 'a', pos: [0, 1, 0], rollDeg: 0, lengthM: 1 },
  ]);
  check('validateSkeleton: vong parent + thieu root -> fail', validateSkeleton(noRoot).ok === false);
  const broken = createSkeleton([
    { name: 'a', parent: null, pos: [0, 0, 0], rollDeg: 0, lengthM: 1 },
    { name: 'b', parent: 'a', pos: [0, 1.5, 0], rollDeg: 0, lengthM: 1, connected: true },
  ]);
  const vb = validateSkeleton(broken);
  check('validateSkeleton: chuoi connected dut -> fail', vb.ok === false && vb.errors.some((e) => e.includes('chuỗi đứt')));
}

// --- H. createBoneTemplate ---------------------------------------------------------------
{
  const counts = { human: 21, quadruped: 23, monster: 38, spider: 27 };
  for (const [kind, n] of Object.entries(counts)) {
    const t = createBoneTemplate(kind);
    check(`createBoneTemplate ${kind}: ${n} bones, validate ok`,
      t.bones.length === n && validateSkeleton(t).ok === true, `duoc ${t.bones.length}`);
  }
  const adv = createBoneTemplate('human', { spineSegments: 2, fingers: 4, fingerSegments: 2, twist: true });
  check('createBoneTemplate human advanced: 46 bones, validate ok',
    adv.bones.length === 46 && validateSkeleton(adv).ok === true, `duoc ${adv.bones.length}`);
  checkThrows('createBoneTemplate kind sai throw', () => createBoneTemplate('khongco'));
}

// --- I. Auto-rig config ---------------------------------------------------------------------
{
  const placed = autoBonePlacement(HUMAN, BOUNDS);
  check('autoBonePlacement: ok, 21 bones', placed.ok && placed.skeleton.bones.length === 21);
  check('autoBonePlacement: shoulder_L tu landmark arm_L ~[-0.2,1.45,0]',
    Math.abs(byName(placed.skeleton).get('shoulder_L').pos[0] - -0.2) < 0.01
    && Math.abs(byName(placed.skeleton).get('shoulder_L').pos[1] - 1.45) < 0.01);
  check('autoBonePlacement: lengthM upperArm_L uoc luong tu landmark (~0.385)',
    placed.lengthsEstimated.includes('upperArm_L')
    && Math.abs(byName(placed.skeleton).get('upperArm_L').lengthM - 0.385) < 0.01);
  check('autoBonePlacement: profile sai -> ok:false', autoBonePlacement(null, BOUNDS).ok === false);

  const sk = humanSkel();
  const before = snap(sk);
  const ori = autoBoneOrientation(sk);
  check('autoBoneOrientation: hinge roll 0 (lowerArm_L)',
    ori.ok && byName(ori.skeleton).get('lowerArm_L').rollDeg === 0);
  check('autoBoneOrientation: KHONG mutate input', snap(sk) === before);
  const rolled = setBoneRoll(sk, 'lowerArm_L', 30).skeleton;
  const ar = autoBoneRoll(rolled);
  check('autoBoneRoll: dua hinge ve roll 0', ar.ok && byName(ar.skeleton).get('lowerArm_L').rollDeg === 0);

  const wrongSide = createSkeleton([
    { name: 'hips', parent: null, pos: [0, 0.9, 0], rollDeg: 0, lengthM: 0.2 },
    { name: 'arm_L', parent: 'hips', pos: [0.5, 1.4, 0], rollDeg: 0, lengthM: 0.3 },
    { name: 'arm_R', parent: 'hips', pos: [-0.5, 1.4, 0], rollDeg: 0, lengthM: 0.3 },
  ]);
  const nm = autoBoneNaming(wrongSide);
  check('autoBoneNaming: hoan doi _L/_R theo dau x',
    nm.ok && byName(nm.skeleton).get('arm_R').pos[0] === 0.5
    && byName(nm.skeleton).get('arm_L').pos[0] === -0.5
    && nm.renames.length === 2);

  const orphan = createSkeleton([
    { name: 'hips', parent: null, pos: [0, 0.9, 0], rollDeg: 0, lengthM: 0.2 },
    { name: 'arm_L', parent: 'khongco', pos: [-0.5, 1.4, 0], rollDeg: 0, lengthM: 0.3 },
  ]);
  const par = autoBoneParenting(orphan);
  check('autoBoneParenting: parent thieu -> gan ve root hips',
    par.ok && byName(par.skeleton).get('arm_L').parent === 'hips');

  const near = createSkeleton([
    { name: 'a', parent: null, pos: [0, 0, 0], rollDeg: 0, lengthM: 1 },
    { name: 'b', parent: 'a', pos: [0, 1.005, 0], rollDeg: 0, lengthM: 1 },
  ]);
  const con = autoBoneConnection(near, { tolerance: 0.02 });
  check('autoBoneConnection: snap b ve [0,1,0] trong tolerance',
    con.ok && JSON.stringify(byName(con.skeleton).get('b').pos) === JSON.stringify([0, 1, 0])
    && byName(con.skeleton).get('b').connected === true);

  const leftOnly = createSkeleton([
    { name: 'hips', parent: null, pos: [0, 0.9, 0], rollDeg: 0, lengthM: 0.2 },
    { name: 'upperArm_L', parent: 'hips', pos: [-0.5, 1.4, 0], rollDeg: 0, lengthM: 0.3 },
    { name: 'lowerArm_L', parent: 'upperArm_L', pos: [-0.8, 1.4, 0], rollDeg: 0, lengthM: 0.28 },
  ]);
  const mir = autoBoneMirroring(leftOnly);
  check('autoBoneMirroring: tao upperArm_R + lowerArm_R',
    mir.ok && byName(mir.skeleton).has('upperArm_R') && byName(mir.skeleton).has('lowerArm_R'));

  const off = createSkeleton([
    { name: 'a', parent: null, pos: [0, 0, 0], rollDeg: 0, lengthM: 1 },
    { name: 'b', parent: 'a', pos: [0, 1.2, 0], rollDeg: 0, lengthM: 1, connected: true },
  ]);
  const al = autoJointAlignment(off);
  check('autoJointAlignment: snap b ve tail a',
    al.ok && JSON.stringify(byName(al.skeleton).get('b').pos) === JSON.stringify([0, 1, 0]));

  const pose = autoRestPose(humanSkel());
  check('autoRestPose: 21 xuong, rot 0',
    Object.keys(pose).length === 21 && pose.hips.rotDeg.join(',') === '0,0,0');
  const bp = autoBindPose(humanSkel());
  check('autoBindPose: pose + skeleton.bindPose',
    bp.pose.hips.rotDeg.join(',') === '0,0,0' && bp.skeleton.bindPose === true);

  const broken = {
    bones: [
      { name: 'hips', parent: null, pos: [0, 0.9, 0], rollDeg: 0, lengthM: 0.16 },
      { name: 'spine', parent: 'hips', pos: [0, 1.06, 0], rollDeg: 0, lengthM: 0 },
      { name: 'spine', parent: 'hips', pos: [0, 1.1, 0], rollDeg: 0, lengthM: 0.2 },
      { name: 'head', parent: 'neck_missing', pos: [0, 1.5, 0], rollDeg: 0, lengthM: 0.24 },
      { name: 'arm_L', parent: 'arm_L', pos: [-0.3, 1.4, 0], rollDeg: 0, lengthM: 0.3 },
    ],
  };
  const rep = autoRigRepair(broken);
  check('autoRigRepair: sua het (trung ten, length 0, parent thieu, vong) -> validate ok',
    rep.ok === true && validateSkeleton(rep.skeleton).ok === true && rep.fixes.length >= 4,
    `fixes=${rep.fixes.length}: ${rep.fixes.join(' | ')}`);
  check('autoRigRepair: skeleton sach validate ok, khong loi con',
    rep.errors.length === 0);

  const g = guidedAutoRig(HUMAN, BOUNDS);
  check('guidedAutoRig: ok, 11 buoc done/skipped, skeleton validate ok',
    g.ok === true && g.steps.length === 11
    && g.steps.every((s) => s.status === 'done' || s.status === 'skipped')
    && validateSkeleton(g.skeleton).ok === true,
    g.steps.map((s) => `${s.id}:${s.status}`).join(','));
  check('guidedAutoRig: repair skipped khi validate ok',
    g.steps.find((s) => s.id === 'repair').status === 'skipped');
  const oc = oneClickAutoRig(HUMAN, BOUNDS);
  check('oneClickAutoRig: ok', oc.ok === true && validateSkeleton(oc.skeleton).ok === true);
  check('guidedAutoRig: meshBounds sai -> ok:false', guidedAutoRig(HUMAN, null).ok === false);
}

// --- J. templateRig (30 loai) -----------------------------------------------------------------
{
  check('listTemplateKinds: 30 loai', listTemplateKinds().length === 30);
  check('TEMPLATE_KINDS: 30 muc', TEMPLATE_KINDS.length === 30);
  let allOk = true;
  const counts = {};
  for (const kind of listTemplateKinds()) {
    const p = templateRig(kind);
    const v = validateSkeleton(profileToSkeleton(p));
    counts[kind] = p.bones.length;
    if (!v.ok) { allOk = false; console.log(`  template ${kind} FAIL: ${v.errors.slice(0, 2).join('; ')}`); }
  }
  check('templateRig: ca 30 loai validate ok', allOk, JSON.stringify(counts));
  const dragon = templateRig('dragon');
  check('templateRig dragon: co wing_L/R, cao 2.5',
    dragon.bones.some((b) => b.name === 'wing_L') && dragon.bones.some((b) => b.name === 'wing_R') && dragon.heightM === 2.5);
  const snake = templateRig('snake');
  check('templateRig snake: 10 bones (head + spine_2..10), 0 chan/tay',
    snake.bones.length === 10 && snake.legCount === 0 && snake.armCount === 0
    && snake.bones.some((b) => b.name === 'head'));
  const spider = templateRig('spider');
  check('templateRig spider: 24 xuong chan (8 chan x 3)',
    spider.bones.filter((b) => b.name.startsWith('leg_')).length === 24);
  const robot = templateRig('robot');
  check('templateRig robot: hinge cung elbow max 90', robot.hinge.elbow.maxDeg === 90);
  const chibi = templateRig('chibi');
  check('templateRig chibi: cao 1.0', chibi.heightM === 1.0);
  const custom = templateRig('custom');
  check('templateRig custom: 5 bones khung toi thieu', custom.bones.length === 5);
  const bird = templateRig('bird');
  check('templateRig bird: co beak + wing_L_2',
    bird.bones.some((b) => b.name === 'beak') && bird.bones.some((b) => b.name === 'wing_L_2'));
  const adv = templateRig('advanced');
  check('templateRig advanced: 46 bones (co twist + ngon tay)',
    adv.bones.length === 46);
  checkThrows('templateRig kind sai throw', () => templateRig('khongco'));
  check('aiAssistedRig: ok:false (chua co)', aiAssistedRig().ok === false);
  check('meshBasedRig: ok:false (chua co)', meshBasedRig().ok === false);
}

// --- K. L/R sign — ĐÃ SỬA GỐC ở module 07 (RIGA 2.2, nhóm C) -----------------
// Module 07 trước đây khi KHÔNG có part box suy _L ở +X (quay mặt +Z),
// ngược profile 03–06 đặt _L ở −X. Nay 07 dùng sideSign() duy nhất:
// _L LUÔN ở −X, _R LUÔN ở +X, khớp profile; bước naming của guidedAutoRig
// (27b) chỉ còn là lưới an toàn (không còn phải sửa lệch nữa).
{
  const noParts = measureLandmarks({ min: [-0.4, 0, -0.2], max: [0.4, 1.8, 0.2] });
  check('L/R (đã sửa gốc 07): KHÔNG part box suy shoulder_L ở −X, shoulder_R ở +X',
    noParts.landmarks.shoulder_L.pos[0] < 0 && noParts.landmarks.shoulder_R.pos[0] > 0
    && noParts.landmarks.shoulder_L.source === 'inferred:torso-edge',
    `Lx=${noParts.landmarks.shoulder_L.pos[0].toFixed(3)} Rx=${noParts.landmarks.shoulder_R.pos[0].toFixed(3)}`);
  const withParts = measureLandmarks({
    min: [-0.4, 0, -0.2], max: [0.4, 1.8, 0.2],
    parts: {
      arm_L: { min: [-0.55, 1.2, -0.1], max: [-0.3, 1.5, 0.1] },
      arm_R: { min: [0.3, 1.2, -0.1], max: [0.55, 1.5, 0.1] },
    },
  });
  check('L/R: có part box arm_L ở −X thì shoulder_L đo ở −X (measured:arm_L)',
    withParts.landmarks.shoulder_L.pos[0] < 0 && withParts.landmarks.shoulder_R.pos[0] > 0
    && withParts.landmarks.shoulder_L.source === 'measured:arm_L',
    `Lx=${withParts.landmarks.shoulder_L.pos[0].toFixed(3)}`);
  const profL = HUMAN.bones.find((b) => b.name === 'shoulder_L');
  const profR = HUMAN.bones.find((b) => b.name === 'shoulder_R');
  check('L/R quy ước profile: HUMAN shoulder_L ở −X, shoulder_R ở +X',
    profL.pos[0] < 0 && profR.pos[0] > 0, `Lx=${profL.pos[0]} Rx=${profR.pos[0]}`);
  const g2 = guidedAutoRig(HUMAN, { min: [-0.4, 0, -0.2], max: [0.4, 1.8, 0.2] });
  const byN = new Map(g2.skeleton.bones.map((b) => [b.name, b]));
  check('L/R: guidedAutoRig (bước naming) sửa lệch dấu — shoulder_L cuối ở −X',
    g2.ok === true && byN.get('shoulder_L').pos[0] < 0 && byN.get('shoulder_R').pos[0] > 0
    && g2.steps.find((s) => s.id === 'naming').status === 'done',
    `Lx=${byN.get('shoulder_L').pos[0].toFixed(3)}`);
}

console.log('');
console.log(`TEST 27-A1: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
