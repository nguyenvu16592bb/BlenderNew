// tests/test-106-skeleton-editor-ops.mjs — RIGA 2.4 BO SUNG SKELETON EDITOR (6 THAO TAC)
// Node-only, khong browser, khong three that. Chay: node tests/test-106-skeleton-editor-ops.mjs
// Exit 1 khi co FAIL. Do that: add tang dung 1 xuong + ten khong trung,
// delete giam dung 1 xuong + con noi lai dung cha moi + chua confirm thi khong
// xoa, duplicate tang dung so xuong (xuong + con) + ten moi khong trung, mirror
// dung vi tri doi xung (sai so 0 mm) + xuong giua bao khong mirror duoc + ly do,
// rename doi dung ten + trung ten bi chan + ky tu la bi chan + references liet
// ke dung, connect khoang cach ve 0 mm + ngat noi dung, undo sau moi thao tac ve
// dung trang thai truoc, tree cap nhat dung sau moi thao tac, runAll 6/6.
// Fixture: createDemoSkeleton106() — 13 xuong, chi co ben trai (de mirror co
// dich), neck lech 20 mm khoi tail chest (gap 20 mm, connected=false).
import assert from 'node:assert/strict';

import {
  SKELETON_EDITOR_OPS_WINDOW, SKELETON_EDITOR_OPS,
  addSkeletonBone, deleteSkeletonBone, duplicateSkeletonBone,
  mirrorSkeletonBone, renameSkeletonBone, connectSkeletonBone,
  disconnectSkeletonBone, collectRenameReferences, isValidBoneName,
  undoSkeletonOp, createSkeletonEditorSession, applySkeletonOp,
  undoLastSkeletonOp, getSkeletonTree,
  createDemoSkeleton106, runAllSkeletonEditorOps,
} from '../js/riga2/106-skeleton-editor-ops.js';
import { normalizeSkeleton } from '../js/riga2/27-bone-factory.js';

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
  assert.equal(a.length, b.length, `${label}: do dai vec khac nhau`);
  for (let i = 0; i < a.length; i++) approx(a[i], b[i], tol, `${label}[${i}]`);
};
const names = (skel) => skel.bones.map((b) => b.name);
const bone = (skel, n) => skel.bones.find((b) => b.name === n);
const treeNames = (node, out = []) => {
  out.push(node.name);
  for (const c of node.children ?? []) treeNames(c, out);
  return out;
};
const findInTree = (node, n) => {
  if (node.name === n) return node;
  for (const c of node.children ?? []) { const hit = findInTree(c, n); if (hit) return hit; }
  return null;
};

// --- 0. Dac ta cua so ---------------------------------------------------------
check('window spec: 6 thao tac, dung id/tieu de', () => {
  assert.equal(SKELETON_EDITOR_OPS_WINDOW.items, 6);
  assert.equal(SKELETON_EDITOR_OPS.length, 6);
  assert.deepEqual(SKELETON_EDITOR_OPS.map((x) => x.id),
    ['add', 'delete', 'duplicate', 'mirror', 'rename', 'connect']);
});

check('demo skeleton 106: 13 xuong, neck gap 20 mm', () => {
  const skel = createDemoSkeleton106();
  assert.equal(skel.bones.length, 13);
  const neck = bone(skel, 'neck');
  assert.equal(neck.pos[1], 1.47);
  assert.equal(neck.connected, false);
});

// --- 1. ADD BONE -------------------------------------------------------------
check('add: tang dung 1 xuong, ten tu dong hand_L_child, parent dung', () => {
  const r = addSkeletonBone(createDemoSkeleton106(), 'hand_L');
  assert.equal(r.status, 'pass');
  assert.equal(r.before.boneCount, 13);
  assert.equal(r.after.boneCount, 14);
  assert.equal(r.details.bone, 'hand_L_child');
  assert.equal(bone(r.skeleton, 'hand_L_child').parent, 'hand_L');
  assert.equal(r.details.lengthMm, 100);
  // head moi = tail cua hand_L: hand_L [−0.24,0.88,0] huong xuong −Y, dai 0.09
  approxVec(bone(r.skeleton, 'hand_L_child').pos, [-0.24, 0.79, 0], 1e-9, 'head xuong moi');
});

check('add: add 2 lan cung cha thi ten khong trung (hand_L_child_2)', () => {
  const r1 = addSkeletonBone(createDemoSkeleton106(), 'hand_L');
  const r2 = addSkeletonBone(r1.skeleton, 'hand_L');
  assert.equal(r2.status, 'pass');
  assert.equal(r2.details.bone, 'hand_L_child_2');
  assert.equal(new Set(names(r2.skeleton)).size, r2.skeleton.bones.length);
});

check('add: chua chon gi (null) thi them vao root, parent=null', () => {
  const r = addSkeletonBone(createDemoSkeleton106(), null);
  assert.equal(r.status, 'pass');
  assert.equal(r.details.bone, 'bone');
  assert.equal(bone(r.skeleton, 'bone').parent, null);
  assert.equal(r.after.boneCount, 14);
});

check('add: ten cho san trung thi FAIL, skeleton khong doi', () => {
  const skel = createDemoSkeleton106();
  const r = addSkeletonBone(skel, 'hand_L', { name: 'head' });
  assert.equal(r.status, 'fail');
  assert.ok(r.errors[0].includes('đã tồn tại'));
  assert.deepEqual(names(r.skeleton), names(skel));
});

check('add: xuong cha khong ton tai thi FAIL', () => {
  const r = addSkeletonBone(createDemoSkeleton106(), 'khong_co');
  assert.equal(r.status, 'fail');
  assert.ok(r.errors[0].includes('không có xương'));
});

check('add: khong mutate input', () => {
  const skel = createDemoSkeleton106();
  const before = JSON.stringify(skel);
  addSkeletonBone(skel, 'hand_L');
  assert.equal(JSON.stringify(skel), before);
});

// --- 2. DELETE BONE ----------------------------------------------------------
check('delete: chua confirm thi KHONG xoa + needsConfirm + liet ke con noi lai', () => {
  const skel = createDemoSkeleton106();
  const r = deleteSkeletonBone(skel, 'lowerArm_L');
  assert.equal(r.status, 'needsConfirm');
  assert.equal(r.needsConfirm, true);
  assert.equal(r.skeleton.bones.length, 13);
  assert.deepEqual(names(r.skeleton), names(skel));
  assert.equal(r.after, null);
  assert.deepEqual(r.details.reparentedChildren,
    [{ child: 'hand_L', oldParent: 'lowerArm_L', newParent: 'upperArm_L' }]);
  assert.equal(r.details.childCount, 1);
});

check('delete: confirmed giam dung 1 xuong + con noi lai dung cha moi', () => {
  const r = deleteSkeletonBone(createDemoSkeleton106(), 'lowerArm_L', { confirmed: true });
  assert.equal(r.status, 'pass');
  assert.equal(r.before.boneCount, 13);
  assert.equal(r.after.boneCount, 12);
  assert.equal(bone(r.skeleton, 'lowerArm_L'), undefined);
  assert.equal(bone(r.skeleton, 'hand_L').parent, 'upperArm_L');
  assert.deepEqual(r.details.reparentedChildren,
    [{ child: 'hand_L', oldParent: 'lowerArm_L', newParent: 'upperArm_L' }]);
});

check('delete: xoa root thi con thanh root (parent=null); xoa hips thi con ve root', () => {
  const r = deleteSkeletonBone(createDemoSkeleton106(), 'root', { confirmed: true });
  assert.equal(r.status, 'pass');
  assert.equal(r.after.boneCount, 12);
  assert.equal(bone(r.skeleton, 'hips').parent, null);
  const r2 = deleteSkeletonBone(createDemoSkeleton106(), 'hips', { confirmed: true });
  assert.equal(r2.status, 'pass');
  assert.equal(bone(r2.skeleton, 'spine').parent, 'root');
  assert.equal(bone(r2.skeleton, 'upperLeg_L').parent, 'root');
});

check('delete: xoa xuong khong ton tai thi FAIL', () => {
  const r = deleteSkeletonBone(createDemoSkeleton106(), 'khong_co', { confirmed: true });
  assert.equal(r.status, 'fail');
  assert.ok(r.errors[0].includes('không có xương'));
});

// --- 3. DUPLICATE BONE -------------------------------------------------------
check('duplicate: xuong + con tang dung so xuong (upperArm_L + 2 con = +3)', () => {
  const r = duplicateSkeletonBone(createDemoSkeleton106(), 'upperArm_L', { includeSubtree: true });
  assert.equal(r.status, 'pass');
  assert.equal(r.before.boneCount, 13);
  assert.equal(r.after.boneCount, 16);
  assert.equal(r.details.createdCount, 3);
  assert.deepEqual(r.details.created, ['upperArm_L_copy', 'lowerArm_L_copy', 'hand_L_copy']);
  assert.equal(bone(r.skeleton, 'hand_L_copy').parent, 'lowerArm_L_copy');
  assert.equal(bone(r.skeleton, 'upperArm_L_copy').parent, 'shoulder_L');
  approxVec(bone(r.skeleton, 'hand_L_copy').pos, [-0.24, 0.88, 0], 1e-9, 'ban sao giu vi tri');
});

check('duplicate: includeSubtree=false chi +1 xuong', () => {
  const r = duplicateSkeletonBone(createDemoSkeleton106(), 'upperArm_L', { includeSubtree: false });
  assert.equal(r.status, 'pass');
  assert.equal(r.after.boneCount, 14);
  assert.deepEqual(r.details.created, ['upperArm_L_copy']);
});

check('duplicate: la (foot_L) +1, ten moi khong trung khi duplicate 2 lan', () => {
  const r1 = duplicateSkeletonBone(createDemoSkeleton106(), 'foot_L');
  const r2 = duplicateSkeletonBone(r1.skeleton, 'foot_L');
  assert.equal(r2.details.created[0], 'foot_L_copy_2');
  assert.equal(new Set(names(r2.skeleton)).size, r2.skeleton.bones.length);
});

check('duplicate: xuong khong ton tai thi FAIL', () => {
  const r = duplicateSkeletonBone(createDemoSkeleton106(), 'khong_co');
  assert.equal(r.status, 'fail');
});

// --- 4. MIRROR BONE ----------------------------------------------------------
check('mirror: dung vi tri doi xung, sai so 0 mm, tao dung 3 xuong _R', () => {
  const r = mirrorSkeletonBone(createDemoSkeleton106(), 'upperArm_L', { plane: 'YZ' });
  assert.equal(r.status, 'pass');
  assert.equal(r.details.maxSymmetryErrorMm, 0);
  assert.deepEqual(r.details.created, ['upperArm_R', 'lowerArm_R', 'hand_R']);
  assert.equal(r.after.boneCount, 16);
  approxVec(bone(r.skeleton, 'upperArm_R').pos, [0.24, 1.42, 0], 1e-9, 'upperArm_R');
  approxVec(bone(r.skeleton, 'lowerArm_R').pos, [0.24, 1.14, 0], 1e-9, 'lowerArm_R');
  approxVec(bone(r.skeleton, 'hand_R').pos, [0.24, 0.88, 0], 1e-9, 'hand_R');
  assert.equal(bone(r.skeleton, 'hand_R').parent, 'lowerArm_R');
  assert.equal(bone(r.skeleton, 'lowerArm_R').parent, 'upperArm_R');
  assert.equal(r.details.unmirrorable.length, 0);
  assert.equal(r.details.partial, false);
});

check('mirror: xuong giua (spine) bao khong mirror duoc + ly do, skeleton khong doi', () => {
  const skel = createDemoSkeleton106();
  const r = mirrorSkeletonBone(skel, 'spine');
  assert.equal(r.status, 'fail');
  assert.deepEqual(names(r.skeleton), names(skel));
  assert.ok(r.errors[0].includes('không mirror được'));
  assert.ok(r.details.unmirrorable[0].reason.includes('hậu tố'));
});

check('mirror: dich da ton tai thi FAIL ro rang', () => {
  const r1 = mirrorSkeletonBone(createDemoSkeleton106(), 'upperArm_L');
  assert.equal(r1.status, 'pass');
  const r2 = mirrorSkeletonBone(r1.skeleton, 'upperArm_L');
  assert.equal(r2.status, 'fail');
  assert.ok(r2.errors[0].includes('đã tồn tại'));
  assert.ok(r2.errors[0].includes('upperArm_R'));
});

check('mirror: con khong mirror duoc duoc bao + ly do, cac xuong doi duoc van tao', () => {
  const added = addSkeletonBone(createDemoSkeleton106(), 'hand_L'); // hand_L_child
  assert.equal(added.status, 'pass');
  const r = mirrorSkeletonBone(added.skeleton, 'upperArm_L');
  assert.equal(r.status, 'pass');
  assert.equal(r.details.partial, true);
  assert.deepEqual(r.details.created, ['upperArm_R', 'lowerArm_R', 'hand_R']);
  assert.equal(r.details.unmirrorable.length, 1);
  assert.equal(r.details.unmirrorable[0].bone, 'hand_L_child');
  assert.ok(r.details.unmirrorable[0].reason.includes('hậu tố'));
  assert.equal(r.details.maxSymmetryErrorMm, 0);
});

check('mirror: mat phang XZ dao Y (kiem plane khac YZ)', () => {
  const r = mirrorSkeletonBone(createDemoSkeleton106(), 'upperArm_L', { plane: 'XZ' });
  assert.equal(r.status, 'pass');
  approxVec(bone(r.skeleton, 'upperArm_R').pos, [-0.24, -1.42, 0], 1e-9, 'upperArm_R dao Y');
});

check('mirror: plane khong hop le thi FAIL', () => {
  const r = mirrorSkeletonBone(createDemoSkeleton106(), 'upperArm_L', { plane: 'XX' });
  assert.equal(r.status, 'fail');
});

// --- 5. RENAME BONE ----------------------------------------------------------
check('rename: doi dung ten + parent ref con cap nhat + references liet ke dung', () => {
  const ctx = {
    clips: [{ name: 'Walk', tracks: ['head', 'hand_L'] }, { name: 'Idle', tracks: ['spine'] }],
    weights: { head: 0.9, hand_L: 0.5 },
    constraints: [{ name: 'look_head', bone: 'head' }, { name: 'aim_hand', target: 'hand_L' }],
  };
  const r = renameSkeletonBone(createDemoSkeleton106(), 'head', 'skull', ctx);
  assert.equal(r.status, 'pass');
  assert.equal(r.before.oldName, 'head');
  assert.equal(r.after.newName, 'skull');
  assert.equal(bone(r.skeleton, 'head'), undefined);
  assert.ok(bone(r.skeleton, 'skull'));
  // head khong co con; doi ten neck thi con head phai doi parent theo:
  const r2 = renameSkeletonBone(createDemoSkeleton106(), 'neck', 'cervical', ctx);
  assert.equal(bone(r2.skeleton, 'head').parent, 'cervical');
  // references cua 'head': clip Walk + weight head + constraint look_head = 3 ngoai skeleton
  const refs = r.details.references;
  assert.ok(refs.some((x) => x.kind === 'clip' && x.clip === 'Walk' && x.track === 'head'));
  assert.ok(refs.some((x) => x.kind === 'weight' && x.bone === 'head'));
  assert.ok(refs.some((x) => x.kind === 'constraint' && x.name === 'look_head' && x.field === 'bone'));
  assert.ok(!refs.some((x) => x.kind === 'clip' && x.clip === 'Idle'));
  assert.ok(!refs.some((x) => x.kind === 'constraint' && x.name === 'aim_hand'));
  assert.equal(r.details.referencesNeedingIntegrator, 3);
});

check('rename: trung ten bi chan, skeleton khong doi', () => {
  const skel = createDemoSkeleton106();
  const r = renameSkeletonBone(skel, 'head', 'spine');
  assert.equal(r.status, 'fail');
  assert.ok(r.errors[0].includes('đã tồn tại'));
  assert.deepEqual(names(r.skeleton), names(skel));
});

check('rename: ky tu la bi chan (khoang trang, /, :, "", ?)', () => {
  for (const bad of ['bad name', 'a/b', 'a:b', 'a"b', 'a?b', 'a*b', 'a|b', '', 'a<b']) {
    const v = isValidBoneName(bad);
    assert.equal(v.ok, false, `ten '${bad}' phai bi chan`);
    const r = renameSkeletonBone(createDemoSkeleton106(), 'head', bad);
    assert.equal(r.status, 'fail', `rename sang '${bad}' phai fail`);
  }
  assert.equal(isValidBoneName('skull_2').ok, true);
  assert.equal(isValidBoneName('hand.L-1').ok, true);
});

check('rename: ten moi trung ten cu thi PASS no-op', () => {
  const r = renameSkeletonBone(createDemoSkeleton106(), 'head', 'head');
  assert.equal(r.status, 'pass');
  assert.equal(r.details.changed, false);
  assert.equal(r.skeleton.bones.length, 13);
});

check('rename: xuong khong ton tai thi FAIL', () => {
  const r = renameSkeletonBone(createDemoSkeleton106(), 'khong_co', 'moi');
  assert.equal(r.status, 'fail');
});

check('collectRenameReferences: ikChain + parent ref trong skeleton', () => {
  const skel = createDemoSkeleton106();
  skel.ikChains = { arm_L: { root: 'upperArm_L', mid: 'lowerArm_L', end: 'hand_L' } };
  const refs = collectRenameReferences(skel, 'lowerArm_L');
  assert.ok(refs.some((x) => x.kind === 'parent' && x.bone === 'hand_L' && x.updatedInSkeleton === true));
  assert.ok(refs.some((x) => x.kind === 'ikChain' && x.chain === 'arm_L' && x.field === 'mid'));
});

// --- 6. CONNECT / DISCONNECT -------------------------------------------------
check('connect: khoang cach 20 mm ve 0 mm, connected=true, con dich theo', () => {
  const skel = createDemoSkeleton106();
  const r = connectSkeletonBone(skel, 'neck');
  assert.equal(r.status, 'pass');
  assert.equal(r.before.gapMm, 20);
  assert.equal(r.after.gapMm, 0);
  assert.equal(r.after.connected, true);
  assert.equal(r.before.connected, false);
  approxVec(bone(r.skeleton, 'neck').pos, [0, 1.45, 0], 1e-9, 'neck ve tail chest');
  approxVec(bone(r.skeleton, 'head').pos, [0, 1.53, 0], 1e-9, 'head dich theo -20 mm');
});

check('connect: da noi san + gap 0 thi PASS no-op', () => {
  const r1 = connectSkeletonBone(createDemoSkeleton106(), 'neck');
  const r2 = connectSkeletonBone(r1.skeleton, 'neck');
  assert.equal(r2.status, 'pass');
  assert.equal(r2.after.gapMm, 0);
  approxVec(bone(r2.skeleton, 'neck').pos, [0, 1.45, 0], 1e-9, 'neck giu nguyen');
});

check('connect: xuong khong co cha (root) thi FAIL', () => {
  const r = connectSkeletonBone(createDemoSkeleton106(), 'root');
  assert.equal(r.status, 'fail');
  assert.ok(r.errors[0].includes('không có parent'));
});

check('disconnect: sau connect, ngat noi dung — connected=false, vi tri giu nguyen', () => {
  const connected = connectSkeletonBone(createDemoSkeleton106(), 'neck');
  assert.equal(connected.after.gapMm, 0);
  const r = disconnectSkeletonBone(connected.skeleton, 'neck');
  assert.equal(r.status, 'pass');
  assert.equal(r.before.connected, true);
  assert.equal(r.after.connected, false);
  assert.equal(r.details.worldPosErrorMm, 0);
  assert.equal(r.after.gapMm, 0);
  approxVec(bone(r.skeleton, 'neck').pos, [0, 1.45, 0], 1e-9, 'neck giu vi tri sau ngat');
});

// --- UNDO --------------------------------------------------------------------
check('undo: undoSkeletonOp tra 1 thao tac ve dung trang thai truoc', () => {
  const skel = createDemoSkeleton106();
  const r = addSkeletonBone(skel, 'hand_L');
  const u = undoSkeletonOp(r);
  assert.equal(u.status, 'pass');
  assert.deepEqual(names(u.skeleton), names(skel));
  // normalizeSkeleton them truong side vao bone nen so sanh voi ban normalized,
  // khong phai ban goc tho (khong co side).
  assert.deepEqual(u.skeleton, normalizeSkeleton(skel).skeleton);
  const bad = undoSkeletonOp({ status: 'pass' });
  assert.equal(bad.status, 'fail');
});

check('undo: undoLastSkeletonOp sau moi thao tac ve dung trang thai truoc', () => {
  const session = createSkeletonEditorSession(createDemoSkeleton106());
  // Cac buoc phai tinh LAZY trong vong lap (moi buoc dung session.skeleton
  // hien tai); tinh eager truoc vong lap se dung skeleton goc cho moi buoc.
  const steps = [
    () => addSkeletonBone(session.skeleton, 'hand_L'),
    () => duplicateSkeletonBone(session.skeleton, 'foot_L'),
    () => mirrorSkeletonBone(session.skeleton, 'upperArm_L'),
    () => renameSkeletonBone(session.skeleton, 'head', 'skull'),
    () => connectSkeletonBone(session.skeleton, 'neck'),
  ];
  const snapshots = [JSON.stringify(session.skeleton)];
  for (const fn of steps) {
    const r = fn();
    assert.equal(r.status, 'pass', `buoc ${r.details?.action} phai pass: ${r.errors?.[0] ?? ''}`);
    snapshots.push(JSON.stringify(r.skeleton));
    applySkeletonOp(session, r, r.details.action);
  }
  assert.equal(session.skeleton.bones.length, 13 + 1 + 1 + 3 + 0 + 0);
  // Undo nguoc: moi lan ve dung snapshot truoc do.
  for (let i = steps.length; i >= 1; i--) {
    const u = undoLastSkeletonOp(session);
    assert.equal(u.status, 'pass');
    assert.equal(JSON.stringify(u.skeleton), snapshots[i - 1], `undo buoc ${i} sai trang thai`);
    assert.equal(u.remaining, i - 1);
  }
  assert.deepEqual(names(session.skeleton), names(createDemoSkeleton106()));
});

check('undo: het stack thi FAIL ro rang', () => {
  const session = createSkeletonEditorSession(createDemoSkeleton106());
  const u = undoLastSkeletonOp(session);
  assert.equal(u.status, 'fail');
  assert.ok(u.errors[0].includes('không còn thao tác'));
  assert.equal(u.remaining, 0);
});

check('undo: applySkeletonOp khong day fail/needsConfirm vao stack', () => {
  const session = createSkeletonEditorSession(createDemoSkeleton106());
  const need = deleteSkeletonBone(session.skeleton, 'lowerArm_L'); // chua confirm
  applySkeletonOp(session, need, 'delete');
  assert.equal(session.undoStack.length, 0);
  assert.equal(session.skeleton.bones.length, 13);
  const bad = renameSkeletonBone(session.skeleton, 'head', 'spine');
  applySkeletonOp(session, bad, 'rename');
  assert.equal(session.undoStack.length, 0);
});

// --- TREE --------------------------------------------------------------------
check('tree: cay long nhau dung sau add/delete/rename', () => {
  const skel = createDemoSkeleton106();
  const tree0 = getSkeletonTree(skel);
  assert.equal(tree0.name, 'root');
  assert.equal(tree0.children.length, 1);
  assert.equal(findInTree(tree0, 'hand_L').parent, 'lowerArm_L');
  assert.equal(findInTree(tree0, 'hand_L').lengthMm, 90);
  // Sau add: hand_L_child nam duoi hand_L.
  const added = addSkeletonBone(skel, 'hand_L');
  const tree1 = getSkeletonTree(added.skeleton);
  const child = findInTree(tree1, 'hand_L_child');
  assert.ok(child);
  assert.equal(child.parent, 'hand_L');
  assert.deepEqual(treeNames(tree1).filter((n) => n === 'hand_L_child'), ['hand_L_child']);
  // Sau delete lowerArm_L: hand_L (va hand_L_child) doi len duoi upperArm_L.
  const deleted = deleteSkeletonBone(added.skeleton, 'lowerArm_L', { confirmed: true });
  const tree2 = getSkeletonTree(deleted.skeleton);
  assert.equal(findInTree(tree2, 'lowerArm_L'), null);
  assert.equal(findInTree(tree2, 'hand_L').parent, 'upperArm_L');
  const upperArm = findInTree(tree2, 'upperArm_L');
  assert.ok(upperArm.children.some((c) => c.name === 'hand_L'));
  // Sau rename: ten moi co trong cay, ten cu mat.
  const renamed = renameSkeletonBone(deleted.skeleton, 'head', 'skull');
  const tree3 = getSkeletonTree(renamed.skeleton);
  assert.ok(findInTree(tree3, 'skull'));
  assert.equal(findInTree(tree3, 'head'), null);
});

// --- RUN ALL -----------------------------------------------------------------
check('runAll: 6/6 pass, so xuong 13 -> 18, tien trinh 100%', () => {
  const out = runAllSkeletonEditorOps();
  assert.equal(out.status, 'pass');
  assert.equal(out.summary, '6/6 thao tác pass');
  assert.equal(out.total, 6);
  assert.equal(out.passed, 6);
  assert.equal(out.failed, 0);
  assert.equal(out.failedStep, null);
  assert.deepEqual(out.rows.map((r) => r.id), ['add', 'delete', 'duplicate', 'mirror', 'rename', 'connect']);
  assert.ok(out.rows.every((r) => r.status === 'pass'));
  assert.deepEqual(out.progress, { done: 6, total: 6, percent: 100 });
  assert.equal(out.boneCount, 18);
  assert.equal(out.undoStackDepth, 6);
  // Kiem chung trang thai cuoi: skull co, neck gap 0, upperArm_R + hand_R co.
  assert.ok(bone(out.skeleton, 'skull'));
  assert.equal(bone(out.skeleton, 'head'), undefined);
  assert.equal(bone(out.skeleton, 'neck').connected, true);
  approxVec(bone(out.skeleton, 'neck').pos, [0, 1.45, 0], 1e-9, 'neck sau runAll');
  assert.ok(bone(out.skeleton, 'upperArm_R'));
  assert.ok(bone(out.skeleton, 'hand_R'));
  assert.equal(bone(out.skeleton, 'lowerArm_L'), undefined);
  // Undo sau runAll ve dung demo ban dau.
  const u = undoLastSkeletonOp(out.session);
  assert.equal(u.status, 'pass');
  assert.equal(u.remaining, 5);
  assert.equal(u.skeleton.bones.length, 18);
});

// ===========================================================================
console.log('');
console.log(`TEST 106-skeleton-editor-ops: ${pass} passed, ${fail} failed (total ${pass + fail})`);
if (fail > 0) {
  console.log('FAILURES:');
  for (const name of failures) console.log(`  - ${name}`);
  process.exit(1);
}
