// tests/test-37-43-e.mjs — RIGA 2.1 nhóm E (Timeline/Retarget/Mocap/Project/Export)
// Node-only, không browser, không three. Chạy: node tests/test-37-43-e.mjs
// Exit 1 khi có FAIL. Riêng MediaPipe chỉ test hàm trả available:false +
// reason trong node (không có window/document).
import assert from 'node:assert/strict';

import { PROFILE as HUMAN } from '../js/riga2/03-profiles-human.js';
import { buildIdleClip, buildWalkClip, buildRunClip } from '../js/riga2/13-clip-idle-walk-run.js';
import { buildAttackClip } from '../js/riga2/14-clip-attack.js';
import { buildBoneMap, retargetClip, checkLeftRight } from '../js/riga2/19-retarget.js';
import {
  createClipLibrary, createAnimation, addClipToLibrary, duplicateAnimation,
  renameAnimation, searchAnimations, mergeAnimations, splitAnimation,
  trimAnimation, reverseAnimation, setSpeed, setFps, createTimelineState,
  scrubTo, addMarker, buildDopeSheet, buildGraphEditor, makeKeyframe,
  insertKeyframe, deleteKeyframe, moveKeyframe, copyKeyframes, pasteKeyframes,
  interpolateKeys, reduceKeyframes, autoKeyframe, validateKeyframes,
  curveFromTrack, smoothCurve, simplifyCurve, mirrorCurve, bakeCurve,
  resampleCurve, compareCurves, blendClips, layerAnimations, transitionClips,
  correctLoop, smoothMotion, optimizeAnimation, validateAnimation,
  samplePoseAt,
} from '../js/riga2/43-timeline-editor.js';
import {
  buildSkeletonMapping, validateMapping, motionQualityScore,
  detectFootSliding, detectJointFlip, detectRootDrift, groundContactAnalysis,
  retargetSkeleton, validateSkeleton, validateIkFk, validateSkin,
  validateAnimationExtended, autoCorrectRetarget, cleanupRetarget,
  bakeRetarget, adjustMotionRange, groundAlignment,
} from '../js/riga2/42-retarget-quality.js';
import {
  buildMediaPipeConfig, isMediaPipeAvailable, mapMediaPipeToRig,
  parseVideoMetadata, extractFrames, frameToTimecode, analyzePrompt,
  promptToAction, promptToSwordCombo, promptToRunning, textToAnimation,
  videoToAnimation, imageToAnimation, motionToMotion, reconstruct3D,
  classifyMotion, recoverMissingJoints, MEDIAPIPE_LANDMARKS,
} from '../js/riga2/37-mocap-ai.js';
import {
  createProject, saveProject, openProject, duplicateProject, getProjectHistory,
  createAssetLibrary, addAsset, searchAssets, previewAsset, updateAsset,
  serializeAnimation, deserializeAnimation, serializeSkeleton,
  deserializeSkeleton, serializePose, deserializePose, validateClipData,
} from '../js/riga2/38-project-assets.js';
import {
  buildExportConfig, validateExportConfig, exportAnimationJson,
  exportSkeletonJson, exportCharacterPackage, buildBvhText,
  buildFbxIntermediate, buildObjIntermediate, optimizeMeshData,
  reduceKeyframesExport, estimateFileSize, validateExport,
  buildEnginePipeline, textureCompressionInfo, exportGlbViaDeps,
} from '../js/riga2/39-export-pipeline.js';

let pass = 0, fail = 0;
const failures = [];
function check(name, fn) {
  try { fn(); pass += 1; console.log(`PASS ${name}`); }
  catch (e) { fail += 1; failures.push(name); console.log(`FAIL ${name} — ${e.message}`); }
}

// --- 43: keyframe insert/delete/interpolate ---
check('43 keyframe insert + bezier midpoint = 5', () => {
  const keys = insertKeyframe([], makeKeyframe(0, [0], 'bezier'));
  const keys2 = insertKeyframe(keys, makeKeyframe(1, [10], 'bezier'));
  assert.equal(keys2.length, 2);
  const mid = interpolateKeys(keys2, 0.5);
  assert.ok(Math.abs(mid[0] - 5) < 1e-9, `mid=${mid[0]} (kỳ vọng 5)`);
});
check('43 keyframe linear midpoint = 5, constant giữ giá trị đầu', () => {
  const lin = [makeKeyframe(0, [0], 'linear'), makeKeyframe(1, [10], 'linear')];
  assert.equal(interpolateKeys(lin, 0.5)[0], 5);
  assert.equal(interpolateKeys(lin, 0.25)[0], 2.5);
  const cst = [makeKeyframe(0, [7], 'constant'), makeKeyframe(1, [10], 'constant')];
  assert.equal(interpolateKeys(cst, 0.9)[0], 7);
});
check('43 keyframe delete/move/copy-paste', () => {
  let keys = [makeKeyframe(0, [0]), makeKeyframe(1, [10]), makeKeyframe(2, [20])];
  keys = deleteKeyframe(keys, 1);
  assert.equal(keys.length, 2);
  keys = moveKeyframe(keys, 1, 1.5);
  assert.equal(keys[1].time, 1.5);
  const clip = copyKeyframes(keys, [0]);
  keys = pasteKeyframes(keys, clip, 3);
  assert.equal(keys.length, 3);
  assert.equal(keys[2].time, 3);
});
check('43 keyframe validate + reduce + auto', () => {
  const keys = [makeKeyframe(0, [0]), makeKeyframe(0.5, [5]), makeKeyframe(1, [10])];
  assert.equal(validateKeyframes(keys).ok, true);
  const { keys: red, removed } = reduceKeyframes(keys, 0.5);
  assert.equal(removed, 1); // key giữa nằm trên đường thẳng
  assert.equal(red.length, 2);
  const r = autoKeyframe([makeKeyframe(0, [0]), makeKeyframe(1, [10])], 0.5, [5.2]);
  assert.equal(r.inserted, false); // lệch 0.2 < ngưỡng 1°
  const r2 = autoKeyframe([makeKeyframe(0, [0]), makeKeyframe(1, [10])], 0.5, [9]);
  assert.equal(r2.inserted, true);
});
check('43 clip library create/duplicate/rename/search/merge/split/trim/reverse/speed/fps', () => {
  const lib = createClipLibrary();
  const walk = buildWalkClip(HUMAN);
  const rec = addClipToLibrary(lib, createAnimation(walk, { category: 'locomotion', tags: ['walk'] }));
  assert.equal(lib.order.length, 1);
  const dup = duplicateAnimation(lib, rec.id);
  assert.equal(lib.order.length, 2);
  renameAnimation(lib, dup.id, 'Walk2');
  assert.equal(lib.clips[dup.id].name, 'Walk2');
  assert.equal(searchAnimations(lib, 'walk').length, 2);
  assert.equal(searchAnimations(lib, '', { category: 'locomotion' }).length, 2);
  const merged = mergeAnimations(walk, buildRunClip(HUMAN));
  assert.ok(Math.abs(merged.duration - (walk.duration + 1.0)) < 1e-6);
  const { first, second } = splitAnimation(walk, 0.6);
  assert.ok(Math.abs(first.duration - 0.6) < 1e-6 && Math.abs(second.duration - 0.6) < 1e-6);
  const trimmed = trimAnimation(walk, 0.2, 0.8);
  assert.ok(Math.abs(trimmed.duration - 0.6) < 1e-6);
  const rev = reverseAnimation(walk);
  assert.equal(rev.tracks.hips.times[0], 0);
  const fast = setSpeed(walk, 2);
  assert.ok(Math.abs(fast.duration - walk.duration / 2) < 1e-6);
  const fps60 = setFps(walk, 60);
  assert.equal(fps60.fps, 60);
  assert.equal(fps60.tracks.hips.times.length, Math.round(walk.duration * 60) + 1);
});
check('43 timeline state scrub/marker/dope/graph', () => {
  const walk = buildWalkClip(HUMAN);
  let st = createTimelineState(walk);
  st = scrubTo(st, 0.5);
  assert.ok(Math.abs(st.currentTime - 0.5) < 1e-6);
  st = addMarker(st, 0.6, 'hit');
  assert.equal(st.markers.length, 1);
  const dope = buildDopeSheet(walk);
  assert.ok(dope.rows.length >= Object.keys(walk.tracks).length);
  const graph = buildGraphEditor(walk, { bones: ['hips'] });
  assert.ok(graph.curves.length >= 3);
  const pose = samplePoseAt(walk, 0.3);
  assert.ok(Array.isArray(pose.hips) && pose.hips.length === 3);
});
check('43 curve smoothing giảm jitter, simplify bớt key, mirror đổi dấu', () => {
  const vals = Array.from({ length: 21 }, (_, i) => 10 * Math.sin(i * 0.5) + (i % 2 ? 3 : -3));
  const curve = { bone: 'x', channel: 'rotation', axis: null, keys: vals.map((v, i) => ({ time: i * 0.05, value: [v], interpolation: 'linear' })) };
  const jit = (ks) => ks.reduce((s, k, i, a) => (i < 2 ? s : s + Math.abs(k.value[0] - 2 * a[i - 1].value[0] + a[i - 2].value[0])), 0);
  const sm = smoothCurve(curve, { passes: 2, strength: 1 });
  assert.ok(jit(sm.keys) < jit(curve.keys) * 0.5, `jitter ${jit(curve.keys).toFixed(1)} -> ${jit(sm.keys).toFixed(1)}`);
  const { curve: simp, removed } = simplifyCurve(curve, 4.0); // nhiễu ±3 nên tol phải > 3 mới rút được
  assert.ok(removed > 0 && simp.keys.length < curve.keys.length);
  const mir = mirrorCurve(curve);
  assert.equal(mir.keys[0].value[0], -curve.keys[0].value[0]);
  const baked = bakeCurve(curve, 30, 1.0);
  assert.equal(baked.keys.length, 31);
  const res = resampleCurve(curve, [0, 0.5, 1.0]);
  assert.equal(res.keys.length, 3);
  assert.ok(compareCurves(curve, sm).maxDiff > 0);
});
check('43 advanced: blend/layer/transition/loop-correct/smooth/optimize/validate', () => {
  const walk = buildWalkClip(HUMAN);
  const run = buildRunClip(HUMAN);
  const blended = blendClips(walk, run, 0.5);
  assert.equal(blended.tracks.hips.times.length, Math.round(Math.max(walk.duration, run.duration) * walk.fps) + 1);
  const layered = layerAnimations(walk, buildAttackClip(HUMAN), { weight: 0.5, mode: 'additive' });
  assert.ok(layered.tracks.hips);
  const trans = transitionClips(walk, run, { fadeDuration: 0.3 });
  assert.ok(trans.duration > walk.duration);
  const { clip: looped, maxLoopErrorDegBefore } = correctLoop(walk);
  assert.ok(maxLoopErrorDegBefore >= 0 && looped.tracks.hips);
  const sm = smoothMotion(walk, { passes: 1, strength: 0.5 });
  assert.equal(sm.name, 'Walk');
  const { clip: opt, removedKeys } = optimizeAnimation(walk, { tolDeg: 0.5 });
  assert.ok(removedKeys >= 0 && opt.tracks.hips.times.length <= walk.tracks.hips.times.length);
  const v = validateAnimation(walk, HUMAN);
  assert.equal(v.ok, true);
  const bad = JSON.parse(JSON.stringify(walk));
  bad.tracks.hips.times[5] = bad.tracks.hips.times[4];
  assert.equal(validateAnimation(bad, HUMAN).ok, false);
});

// --- 42: retarget quality ---
check('42 retarget qua module 19 deps + mapping validate', () => {
  const walk = buildWalkClip(HUMAN);
  const deps = { buildBoneMap, retargetClip, checkLeftRight };
  const r = retargetSkeleton('humanoid', walk, HUMAN, HUMAN, deps);
  assert.equal(r.available, true);
  assert.equal(Object.keys(r.clip.tracks).length, Object.keys(walk.tracks).length);
  const mapping = buildSkeletonMapping(HUMAN, HUMAN);
  assert.equal(Object.keys(mapping.map).length, HUMAN.bones.length);
  assert.equal(validateMapping(mapping, HUMAN, HUMAN).ok, true);
  const facial = retargetSkeleton('facial', walk, HUMAN, HUMAN, deps);
  assert.equal(facial.available, false);
  const noDeps = retargetSkeleton('humanoid', walk, HUMAN, HUMAN, {});
  assert.equal(noDeps.available, false);
});
check('42 quality score: clip tốt (Idle) > 80, clip lỗi foot-slide thấp', () => {
  const idle = buildIdleClip(HUMAN);
  const good = motionQualityScore(idle, HUMAN);
  console.log(`  Idle score=${good.score} penalties=${JSON.stringify(good.penalties)}`);
  assert.ok(good.score > 80, `Idle score=${good.score} (kỳ vọng > 80)`);
  assert.equal(good.grade, 'good');
  const bad = JSON.parse(JSON.stringify(buildWalkClip(HUMAN)));
  bad.name = 'BadSlide';
  bad.tracks.hips.positions = bad.tracks.hips.positions.map((p, i) => [0, p[1], i * 0.03]);
  bad.tracks.upperLeg_L.rotationsDeg[10] = [120, 0, 0];
  const badScore = motionQualityScore(bad, HUMAN);
  console.log(`  Bad score=${badScore.score} slide=${badScore.measured.footSlideM}m drift=${badScore.measured.rootDriftM}m flips=${badScore.measured.flipCount}`);
  assert.ok(badScore.score < 60, `Bad score=${badScore.score} (kỳ vọng < 60)`);
  assert.ok(badScore.score < good.score);
  assert.equal(badScore.grade, 'poor');
});
check('42 detect foot-slide / flip / drift / ground + skeleton/IKFK/skin/animation validation', () => {
  const walk = buildWalkClip(HUMAN);
  const slide = detectFootSliding(walk, HUMAN);
  assert.ok(slide.slideM > 0 && slide.groundFrames > 0);
  const flips = detectJointFlip(walk, HUMAN);
  assert.equal(flips.flipCount, 0);
  const drift = detectRootDrift(walk, HUMAN);
  assert.ok(drift.driftM < 0.01, `Walk tại chỗ drift=${drift.driftM}`);
  const ground = groundContactAnalysis(walk, HUMAN);
  assert.ok(ground.totalFrames > 0);
  assert.equal(validateSkeleton(HUMAN).ok, true);
  const broken = JSON.parse(JSON.stringify(HUMAN));
  broken.bones = broken.bones.filter((b) => b.name !== 'head');
  assert.equal(validateSkeleton(broken).ok, false);
  const ikfk = validateIkFk(HUMAN, { lowerArm_L: { rotDeg: [0, 0, 10] } });
  assert.equal(ikfk.ok, true);
  const skinNoData = validateSkin(null, HUMAN);
  assert.equal(skinNoData.available, false);
  const skin = validateSkin({ vertices: [{ influences: [{ bone: 'hips', weight: 1 }] }, { influences: [] }] }, HUMAN);
  assert.equal(skin.ok, false); // 1 đỉnh thiếu weight
  const ext = validateAnimationExtended(walk, HUMAN, {});
  assert.equal(ext.ok, true);
  const cleaned = cleanupRetarget(walk);
  assert.equal(cleaned.removedDuplicateFrames, 0);
  const baked = bakeRetarget(walk, 30);
  assert.equal(baked.fps, 30);
  const adj = adjustMotionRange(walk, 0.5);
  assert.equal(adj.tracks.hips.rotationsDeg[0][0], walk.tracks.hips.rotationsDeg[0][0] * 0.5);
  const ga = groundAlignment(walk, HUMAN);
  assert.ok(typeof ga.shiftY === 'number');
});

// --- 37: mocap / AI ---
check('37 MediaPipe trong node trả available:false + reason', () => {
  const cfg = buildMediaPipeConfig();
  assert.equal(cfg.available, false);
  assert.ok(typeof cfg.reason === 'string' && cfg.reason.length > 0);
  assert.equal(cfg.landmarkCount, 33);
  assert.equal(MEDIAPIPE_LANDMARKS.length, 33);
  const avail = isMediaPipeAvailable();
  assert.equal(avail.available, false);
  assert.ok(avail.reason.includes('node'));
});
check('37 mapMediaPipeToRig trên landmark giả + recover + classify', () => {
  const lm = MEDIAPIPE_LANDMARKS.map((_, i) => ({ x: 0.5 + (i % 5) * 0.01, y: 0.2 + (i % 7) * 0.02, z: 0, visibility: 0.9 }));
  const mapped = mapMediaPipeToRig(lm, HUMAN);
  assert.equal(mapped.available, true);
  assert.ok(mapped.meanConfidence > 0.8);
  assert.ok(mapped.mappedBones.includes('hips'));
  const short = mapMediaPipeToRig(lm.slice(0, 10), HUMAN);
  assert.equal(short.available, false);
  const frames = [
    { time: 0, joints: { hips: [0, 1, 0], hand_L: [0.2, 1.2, 0] } },
    { time: 0.033, joints: { hips: [0, 1, 0.01], hand_L: null } },
    { time: 0.066, joints: { hips: [0, 1, 0.02], hand_L: [0.2, 1.2, 0.02] } },
  ];
  const rec = recoverMissingJoints(frames);
  assert.equal(rec.recoveredJoints, 1);
  assert.ok(rec.frames[1].joints.hand_L);
  const cls = classifyMotion(frames);
  assert.ok(['idle', 'walk', 'run', 'gesture'].includes(cls.label));
  const r3 = reconstruct3D({ nose: [0.5, 0.1], left_hip: [0.45, 0.5], right_hip: [0.55, 0.5] }, { heightM: 1.7 });
  assert.ok(r3.scaleMperPx !== null);
  assert.equal(r3.depthNote.includes('z = 0'), true);
});
check('37 video import chỉ metadata + frame list, không decode', () => {
  const meta = parseVideoMetadata({ name: 'clip.mp4', size: 1234, duration: 10, fps: 30 });
  assert.equal(meta.supported, true);
  assert.equal(meta.canDecodeInNode, false);
  const badFmt = parseVideoMetadata({ name: 'clip.avi', size: 1 });
  assert.equal(badFmt.supported, false);
  const fr = extractFrames({ duration: 2, fps: 30 });
  assert.equal(fr.available, true);
  assert.equal(fr.count, 60);
  assert.equal(frameToTimecode(90, 30), '00:00:03:00');
});
check('37 text-to-animation: "đấm kiếm" -> Attack + weapon, "chạy" -> Run', () => {
  const a = analyzePrompt('đấm kiếm');
  assert.equal(a.clip, 'Attack');
  assert.equal(a.params.weapon, true);
  assert.ok(a.confidence > 0);
  assert.equal(a.procedural, true);
  assert.ok(a.matchedKeywords.includes('kiếm'));
  const r = analyzePrompt('chạy');
  assert.equal(r.clip, 'Run');
  const idle = analyzePrompt('đứng yên nghỉ');
  assert.equal(idle.clip, 'Idle');
  assert.equal(promptToSwordCombo('múa kiếm liên chiêu').clip, 'Slash');
  assert.equal(promptToRunning('chạy nhanh').clip, 'Run');
  assert.equal(promptToAction('đánh nhau').clip, 'Attack');
  const noMatch = analyzePrompt('xyzqqq');
  assert.equal(noMatch.clip, 'Idle');
  assert.equal(noMatch.confidence, 0);
  assert.ok(noMatch.unmatchedKeywords.length > 0);
});
check('37 model AI thật trả available:false (không bịa)', () => {
  assert.equal(videoToAnimation().available, false);
  assert.equal(imageToAnimation().available, false);
  assert.equal(motionToMotion().available, false);
  const t = textToAnimation('chạy');
  assert.equal(t.clip, 'Run');
  assert.equal(t.built, false); // chưa truyền clipBuilders
});

// --- 38: project / assets ---
check('38 project save/load JSON round-trip + duplicate + history', () => {
  const p = createProject('Test', { template: 'human-anim' });
  assert.equal(p.template, 'human-anim');
  const saved = saveProject(p);
  assert.ok(saved.bytes > 0 && saved.json.includes('Test'));
  const loaded = openProject(saved.json);
  assert.equal(loaded.name, 'Test');
  assert.equal(loaded.id, p.id);
  const dup = duplicateProject(p, 'Test copy');
  assert.notEqual(dup.id, p.id);
  assert.equal(dup.name, 'Test copy');
  assert.ok(getProjectHistory(p).length >= 1);
  assert.throws(() => openProject('{"name": 1}'), /không hợp lệ/);
});
check('38 asset library search/preview/version + serialize round-trip', () => {
  const lib = createAssetLibrary();
  const walk = buildWalkClip(HUMAN);
  const a = addAsset(lib, { name: 'Walk', category: 'animation', tags: ['walk'], data: walk });
  const b = addAsset(lib, { name: 'Human', category: 'skeleton', tags: ['human'], data: HUMAN });
  assert.equal(searchAssets(lib, 'walk').length, 1);
  assert.equal(searchAssets(lib, '', { category: 'skeleton' }).length, 1);
  const prev = previewAsset(lib, a.id);
  assert.equal(prev.summary.kind, 'animation');
  assert.equal(prev.summary.trackCount, Object.keys(walk.tracks).length);
  const upd = updateAsset(lib, a.id, { tags: ['walk', 'loop'] });
  assert.equal(upd.version, 2);
  const s = serializeAnimation(walk);
  const back = deserializeAnimation(s.json);
  assert.equal(back.name, walk.name);
  assert.equal(back.tracks.hips.times.length, walk.tracks.hips.times.length);
  assert.equal(validateClipData(back).ok, true);
  const sk = serializeSkeleton(HUMAN);
  assert.equal(deserializeSkeleton(sk.json).bones.length, HUMAN.bones.length);
  const pose = { hips: { rotDeg: [0, 0, 0], pos: [0, 1, 0] } };
  assert.deepEqual(deserializePose(serializePose(pose).json), pose);
  assert.throws(() => addAsset(lib, { name: 'X', category: 'nope' }), /không hỗ trợ/);
});

// --- 39: export pipeline ---
check('39 export config validate + JSON/BVH/FBX-intermediate/OBJ', () => {
  const cfg = buildExportConfig('glb', { compression: 'draco' });
  const v = validateExportConfig(cfg);
  assert.equal(v.ok, true);
  assert.ok(v.warnings.length > 0); // draco cần encoder ngoài
  assert.equal(validateExportConfig({ format: 'glb', unitScale: -1 }).ok, false);
  assert.equal(validateExportConfig(buildExportConfig('fbx')).ok, true);
  const walk = buildWalkClip(HUMAN);
  const aj = exportAnimationJson(walk);
  assert.ok(aj.bytes > 0 && JSON.parse(aj.json).name === 'Walk');
  const sj = exportSkeletonJson(HUMAN);
  assert.ok(sj.boneCount > 0);
  const pkg = exportCharacterPackage(HUMAN, [walk]);
  assert.equal(pkg.clipCount, 1);
  const bvh = buildBvhText(HUMAN, walk);
  assert.ok(bvh.text.includes('HIERARCHY') && bvh.text.includes('MOTION'));
  assert.ok(bvh.text.includes('Frames: 37'));
  assert.equal(bvh.frames, 37);
  const fbx = buildFbxIntermediate(HUMAN, [walk]);
  assert.equal(fbx.available, false);
  assert.ok(fbx.reason.includes('Blender'));
  const obj = buildObjIntermediate(HUMAN);
  assert.ok(obj.text.includes('v ') && obj.vertices === HUMAN.bones.length);
});
check('39 export optimization + size estimation + engine pipelines', () => {
  const mesh = { positions: [[0, 0, 0], [0, 0, 0], [1, 0, 0], [1, 0, 0]], indices: [0, 1, 2, 3] };
  const opt = optimizeMeshData(mesh);
  assert.equal(opt.optimizedVertices, 2);
  assert.equal(opt.mergedVertices, 2);
  const walk = buildWalkClip(HUMAN);
  const { clip: red, removedKeys } = reduceKeyframesExport(walk, 0.5);
  assert.ok(removedKeys >= 0);
  assert.ok(red.tracks.hips.times.length <= walk.tracks.hips.times.length);
  const est = estimateFileSize({ format: 'bvh', clip: walk, profile: HUMAN });
  assert.equal(est.exact, true);
  assert.ok(est.estimatedBytes > 0);
  const estGlb = estimateFileSize({ format: 'glb', clip: walk, profile: HUMAN });
  assert.equal(estGlb.exact, false);
  assert.ok(estGlb.estimatedBytes > 0);
  assert.equal(validateExport('{"a":1}', { format: 'json' }).ok, true);
  assert.equal(validateExport('not json', { format: 'json' }).ok, false);
  const pipe = buildEnginePipeline('unreal');
  assert.equal(pipe.engine, 'unreal');
  assert.equal(pipe.upAxis, 'Z');
  assert.ok(pipe.note.includes('GLB dùng chung'));
  assert.equal(buildEnginePipeline('three.js').upAxis, 'Y');
  assert.equal(textureCompressionInfo().available, false);
  assert.throws(() => buildEnginePipeline('maya'), /không hỗ trợ/);
});
let glbPromise = null;
check('39 GLB qua deps thiếu trả available:false (không bịa file)', () => {
  glbPromise = exportGlbViaDeps({}, null, null, null, []);
  assert.ok(glbPromise instanceof Promise);
});
const glbResult = await glbPromise;
check('39 GLB deps thiếu: kết quả awaited', () => {
  assert.equal(glbResult.available, false);
  assert.ok(glbResult.reason.includes('module 21'));
});

console.log('');
console.log(`${pass} passed, ${fail} failed`);
if (failures.length) console.log('FAILURES:', failures.join(', '));
process.exit(fail ? 1 : 0);
