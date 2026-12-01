// tests/test-61-f.mjs — RIGA 2.2 (nhóm F)
// Node, không browser, không three thật. Chạy: node tests/test-61-f.mjs
// Kiểm (đo được, không chỉ đếm pass):
//   GLB round-trip: parse lại GLB thật (build nhị phân trong test),
//     đếm xương/clip/track/shape key/material/texture còn đủ không;
//     minify JSON chunk tiết kiệm byte thật + parse lại được.
//   FBX: báo cáo trung thực available:false khi không có bằng chứng
//     Blender; available:true khi có blenderEvidence hợp lệ.
//   Project: serialize/deserialize khôi phục 100% field (đo bằng
//     flattenPaths); autosave -> "crash" -> recovery khôi phục đủ field.
//   Pose library (501): lưu/tải pose + IK state, sai số góc 0°.
//   IK animation library (355): lưu/tải clip + IK target keys,
//     sai số góc 0°, đủ track/frame.
//   Spine 2D (2060): validate cấu trúc JSON được, nhưng pipeline
//     report luôn available:false + lý do thật.

import {
  parseGlb, countGlbContents, verifyExportedGlbRoundTrip,
  checkShapeKeysInGlb, checkMaterialsInGlb, checkTexturesInGlb,
  measureCompression, minifyGlbJson, measureGlbSizeParts,
  exportFbxReport, serializeProject, deserializeProject,
  countProjectFields, measureProjectRestore,
  createMemoryStorage, autosaveKeyFor, autosaveProject, recoverAutosave,
  createPoseLibrary, savePoseToLibrary, loadPoseFromLibrary, measurePoseError,
  createClipLibrary, saveClipToLibrary, loadClipFromLibrary, measureClipError,
  checkSpine2dAsset, spine2dPipelineReport, mapSpineBonesToRiga,
} from '../js/riga2/61-export-verify.js';
import { PROFILE as HUMAN } from '../js/riga2/03-profiles-human.js';
import { buildWalkClip, buildIdleClip } from '../js/riga2/13-clip-idle-walk-run.js';

let pass = 0; let fail = 0;
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (cond) pass++; else fail++;
}

// ---------------------------------------------------------------------------
// Fixture: build GLB nhị phân thật (header + JSON chunk + BIN chunk).
// JSON mô tả: 1 skin 21 joints, 2 animation (Walk 14 channels, Idle 6),
// 1 mesh 1 primitive có 2 morph targets, 2 materials, 2 images
// (1 embedded bufferView, 1 uri ngoài), 2 textures.
// ---------------------------------------------------------------------------
function buildTestGlb({ pretty = false } = {}) {
  const jointNames = HUMAN.bones.map((b) => b.name);
  const json = {
    asset: { version: '2.0', generator: 'test-61-f' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [
      { name: 'Armature', children: [1] },
      { name: 'hips', skin: 0, children: [2] },
      { name: 'Mesh', mesh: 0, skin: 0 },
    ],
    skins: [{ joints: jointNames.map((_, i) => i + 1), skeleton: 1 }],
    meshes: [{
      name: 'Body',
      primitives: [{
        attributes: { POSITION: 0, NORMAL: 1, JOINTS_0: 2, WEIGHTS_0: 3 },
        indices: 4, material: 0,
        targets: [{ POSITION: 5 }, { POSITION: 6 }],
      }],
      weights: [0.5, 0.25],
    }],
    materials: [
      { name: 'Skin', pbrMetallicRoughness: { baseColorFactor: [0.8, 0.6, 0.5, 1], metallicFactor: 0, roughnessFactor: 0.8, baseColorTexture: { index: 0 } } },
      { name: 'Cloth', pbrMetallicRoughness: { baseColorFactor: [0.2, 0.3, 0.8, 1], metallicFactor: 0.1, roughnessFactor: 0.9, baseColorTexture: { index: 1 } }, doubleSided: true },
    ],
    textures: [{ source: 0 }, { source: 1 }],
    images: [
      { name: 'skin.png', mimeType: 'image/png', bufferView: 0 },
      { name: 'cloth.png', mimeType: 'image/png', uri: 'cloth.png' },
    ],
    animations: [
      { name: 'Walk', channels: Array.from({ length: 14 }, (_, i) => ({ sampler: i, target: { node: 1, path: 'rotation' } })), samplers: [] },
      { name: 'Idle', channels: Array.from({ length: 6 }, (_, i) => ({ sampler: i, target: { node: 1, path: 'rotation' } })), samplers: [] },
    ],
    accessors: Array.from({ length: 7 }, (_, i) => ({ bufferView: i, componentType: 5126, count: 10, type: 'VEC3' })),
    bufferViews: [{ buffer: 0, byteLength: 64 }, { buffer: 0, byteLength: 64 }],
    buffers: [{ byteLength: 128 }],
  };
  const jsonText = pretty ? JSON.stringify(json, null, 2) : JSON.stringify(json);
  const jsonBytes = new TextEncoder().encode(jsonText);
  const jsonPad = (4 - (jsonBytes.length % 4)) % 4;
  const binBytes = new Uint8Array(128).fill(7);
  const totalLen = 12 + 8 + jsonBytes.length + jsonPad + 8 + binBytes.length;
  const out = new Uint8Array(totalLen);
  const view = new DataView(out.buffer);
  out.set([0x67, 0x6c, 0x54, 0x46], 0); // 'glTF'
  view.setUint32(4, 2, true);
  view.setUint32(8, totalLen, true);
  view.setUint32(12, jsonBytes.length + jsonPad, true);
  out.set([0x4a, 0x53, 0x4f, 0x4e], 16); // 'JSON'
  out.set(jsonBytes, 20);
  for (let i = 0; i < jsonPad; i++) out[20 + jsonBytes.length + i] = 0x20;
  const binOff = 20 + jsonBytes.length + jsonPad;
  view.setUint32(binOff, binBytes.length, true);
  out.set([0x42, 0x49, 0x4e, 0x00], binOff + 4); // 'BIN\0'
  out.set(binBytes, binOff + 8);
  return { buffer: out.buffer, jointCount: jointNames.length };
}

const walkClip = buildWalkClip(HUMAN);
const idleClip = buildIdleClip(HUMAN);

// ------------------------------------------------------- 1: parse + counts ---
{
  const { buffer, jointCount } = buildTestGlb();
  const parsed = parseGlb(buffer);
  check('61 parseGlb: header + JSON ok', parsed.ok && parsed.magic === 'glTF' && parsed.version === 2,
    `magic=${parsed.magic} v=${parsed.version} total=${parsed.totalBytes}B json=${parsed.jsonChunkBytes}B bin=${parsed.binChunkBytes}B`);
  const c = countGlbContents(parsed.json);
  check('61 countGlbContents: xương/clip/track', c.joints === jointCount && c.animations === 2 && c.channels === 20,
    `joints=${c.joints} (cần ${jointCount}), animations=${c.animations}, channels=${c.channels}`);
  check('61 countGlbContents: shape/material/texture', c.morphTargets === 2 && c.materials === 2
    && c.textures === 2 && c.images === 2 && c.embeddedImages === 1 && c.externalImages === 1,
    `morph=${c.morphTargets}, materials=${c.materials}, textures=${c.textures}, images=${c.images} (embedded ${c.embeddedImages}, ngoài ${c.externalImages})`);
  const bad = parseGlb(new Uint8Array([1, 2, 3]).buffer);
  check('61 parseGlb: file hỏng báo lỗi', !bad.ok && bad.errors.length > 0, bad.errors.join('; '));
}

// ------------------------------------------------- 2: round-trip verify -----
{
  const { buffer, jointCount } = buildTestGlb();
  const v = verifyExportedGlbRoundTrip(buffer, {
    bones: jointCount, clips: 2, tracks: 20, shapeKeys: 2,
    materials: 2, textures: 2, images: 2, embeddedImages: 1,
  });
  check('61 round-trip: đủ xương/clip/track/shape/material/texture', v.ok && v.missing.length === 0,
    `ok=${v.ok}, counts joints=${v.counts.joints} anims=${v.counts.animations} channels=${v.counts.channels} morph=${v.counts.morphTargets}`);
  const vShort = verifyExportedGlbRoundTrip(buffer, { bones: jointCount + 5, clips: 3 });
  check('61 round-trip: thiếu xương/clip báo missing thật', !vShort.ok && vShort.missing.length === 2,
    vShort.missing.join(' | '));
  const sk = checkShapeKeysInGlb(buffer);
  check('61 checkShapeKeysInGlb: 2 morph targets', sk.present && sk.totalTargets === 2,
    sk.note);
  const mt = checkMaterialsInGlb(buffer);
  check('61 checkMaterialsInGlb: 2 materials + PBR', mt.count === 2
    && mt.materials[0].baseColorTexture === true && mt.materials[1].doubleSided === true,
    `names=${mt.names.join(',')}, skin.baseColorTexture=${mt.materials[0].baseColorTexture}, cloth.doubleSided=${mt.materials[1].doubleSided}`);
  const tx = checkTexturesInGlb(buffer);
  check('61 checkTexturesInGlb: 1 embedded + 1 ngoài', tx.images === 2 && tx.embedded === 1 && tx.external === 1,
    tx.note);
  // GLB không có morph/material/texture -> báo không có, không giả vờ.
  const bare = buildTestGlb();
  const bareJson = JSON.parse(new TextDecoder().decode(new Uint8Array(bare.buffer).subarray(20, 20 + parseGlb(bare.buffer).jsonChunkBytes)));
  delete bareJson.meshes[0].primitives[0].targets;
  delete bareJson.meshes[0].weights;
  bareJson.materials = [];
  bareJson.textures = [];
  bareJson.images = [];
  const bareGlb = buildTestGlb();
  const bareBytes = new TextEncoder().encode(JSON.stringify(bareJson));
  const barePad = (4 - (bareBytes.length % 4)) % 4;
  const bareTotal = 12 + 8 + bareBytes.length + barePad;
  const bareOut = new Uint8Array(bareTotal);
  const bv = new DataView(bareOut.buffer);
  bareOut.set([0x67, 0x6c, 0x54, 0x46], 0);
  bv.setUint32(4, 2, true);
  bv.setUint32(8, bareTotal, true);
  bv.setUint32(12, bareBytes.length + barePad, true);
  bareOut.set([0x4a, 0x53, 0x4f, 0x4e], 16);
  bareOut.set(bareBytes, 20);
  for (let i = 0; i < barePad; i++) bareOut[20 + bareBytes.length + i] = 0x20;
  const skBare = checkShapeKeysInGlb(bareOut.buffer);
  const mtBare = checkMaterialsInGlb(bareOut.buffer);
  const txBare = checkTexturesInGlb(bareOut.buffer);
  check('61 GLB trơ: shape/material/texture báo 0 thật', !skBare.present && skBare.totalTargets === 0
    && mtBare.count === 0 && txBare.images === 0,
    `morph=${skBare.totalTargets}, materials=${mtBare.count}, images=${txBare.images}`);
  void bareGlb;
}

// ------------------------------------------------------- 3: compression -----
{
  const { buffer } = buildTestGlb({ pretty: true });
  const parts = measureGlbSizeParts(buffer);
  check('61 measureGlbSizeParts: json+bin = tổng', parts.jsonBytes + parts.binBytes <= parts.totalBytes
    && parts.jsonPct > 50,
    `total=${parts.totalBytes}B json=${parts.jsonBytes}B (${parts.jsonPct}%) bin=${parts.binBytes}B`);
  const min = minifyGlbJson(buffer);
  check('61 minifyGlbJson: tiết kiệm byte thật + parse lại được', min.savedBytes > 0 && min.reparseOk
    && min.afterBytes < min.beforeBytes,
    `${min.beforeBytes} -> ${min.afterBytes}B (tiết kiệm ${min.savedBytes}B, ${min.pctSaved}%), json ${min.jsonBeforeBytes} -> ${min.jsonAfterBytes}B`);
  const m = measureCompression(1000, 640);
  check('61 measureCompression: 1000 -> 640 = 36%', m.savedBytes === 360 && m.ratio === 0.64 && m.pctSaved === 36,
    `saved=${m.savedBytes}B ratio=${m.ratio} pct=${m.pctSaved}%`);
  const m2 = measureCompression(new Uint8Array(500).buffer, new Uint8Array(500).buffer);
  check('61 measureCompression: không nhỏ hơn -> compressed=false', m2.compressed === false && m2.savedBytes === 0);
}

// ------------------------------------------------------------- 4: FBX -------
{
  const rep = exportFbxReport(HUMAN, [walkClip, idleClip]);
  check('61 exportFbxReport: web KHÔNG viết FBX, available=false', rep.available === false
    && rep.webCanWriteFbxBinary === false && /Blender addon/.test(rep.reason)
    && rep.intermediate.bones === HUMAN.bones.length && rep.clipNames.length === 2,
    `bones=${rep.intermediate.bones}, clips=${rep.clipNames.join(',')}, addon=${rep.addon.file} operator=${rep.addon.operator}`);
  const repOk = exportFbxReport(HUMAN, [walkClip], {
    blenderEvidence: { fbxBytes: 123456, magicOk: true, validated: true, exportedBy: 'blender-5.1.2' },
  });
  check('61 exportFbxReport: có bằng chứng Blender -> available=true', repOk.available === true
    && repOk.evidence.fbxBytes === 123456,
    `evidence fbxBytes=${repOk.evidence.fbxBytes}`);
  const repBad = exportFbxReport(HUMAN, [walkClip], {
    blenderEvidence: { fbxBytes: 0, magicOk: false, validated: false },
  });
  check('61 exportFbxReport: bằng chứng sai -> vẫn false', repBad.available === false);
}

// ---------------------------------------------------------- 5: project ------
function makeFullProject() {
  return {
    id: 'proj_test61', name: 'Test61 Project', version: 3, template: 'human-anim',
    profileId: 'human', profile: HUMAN, clips: [walkClip, idleClip],
    weights: { vertices: [
      { index: 0, influences: [{ bone: 'hips', weight: 1 }] },
      { index: 1, influences: [{ bone: 'upperLeg_L', weight: 0.7 }, { bone: 'lowerLeg_L', weight: 0.3 }] },
    ] },
    settings: { fps: 30, upAxis: 'Y', compression: 'none', ikFk: 0.8 },
    library: { poses: ['IdlePose'], clips: ['Walk'] },
    history: [{ action: 'create', version: 1, at: 1700000000000 }],
    createdAt: 1700000000000, updatedAt: 1700000001000,
  };
}
{
  const project = makeFullProject();
  const ser = serializeProject(project);
  const counted = countProjectFields(project);
  check('61 serializeProject: JSON + đếm field', ser.bytes > 1000 && ser.fieldCount > 100,
    `bytes=${ser.bytes}, fieldCount=${ser.fieldCount}`);
  const de = deserializeProject(ser.json);
  // So với bản ĐÃ serialize (serialize tự cập nhật updatedAt -> khác gốc 1 field).
  const stored = JSON.parse(ser.json);
  delete stored.schemaVersion;
  const restore = measureProjectRestore(stored, de.project);
  check('61 deserializeProject: khôi phục 100% field', restore.restoredPct === 100 && restore.missingCount === 0,
    `restored ${restore.restoredFields}/${restore.totalFields} field (${restore.restoredPct}%)`);
  // Mất 1 field -> đo được field thiếu (không giả vờ 100%).
  const damaged = JSON.parse(ser.json);
  delete damaged.schemaVersion;
  delete damaged.settings.ikFk;
  delete damaged.clips[0].tracks.upperLeg_L;
  const restore2 = measureProjectRestore(stored, damaged);
  check('61 measureProjectRestore: mất field đo được', restore2.restoredPct < 100 && restore2.missingCount === 149
    && !('ikFk' in damaged.settings),
    `restored ${restore2.restoredFields}/${restore2.totalFields} (${restore2.restoredPct}%), missing=${restore2.missingCount} vd ${restore2.missingFields[0]}`);
  let threw = false;
  try { serializeProject({ name: 'no-id' }); } catch { threw = true; }
  check('61 serializeProject: project thiếu id throw', threw);
  let threw2 = false;
  try { deserializeProject(JSON.stringify({ schemaVersion: 99, id: 'x', name: 'y', version: 1 })); } catch { threw2 = true; }
  check('61 deserializeProject: schemaVersion lạ throw', threw2);
}

// --------------------------------------------------- 6: autosave/recovery ---
{
  const storage = createMemoryStorage();
  const project = makeFullProject();
  const totalFields = countProjectFields(project).totalFields;
  const saved = autosaveProject(storage, project);
  check('61 autosaveProject: ghi memory storage', saved.bytes > 1000 && saved.storageKind === 'memory'
    && saved.key === autosaveKeyFor('proj_test61'),
    `key=${saved.key}, bytes=${saved.bytes}, savedAt=${saved.savedAt}`);
  // "Crash" giả lập: drop tham chiếu project gốc, chỉ còn storage.
  let crashedProject = project;
  crashedProject = null;
  void crashedProject;
  const rec = recoverAutosave(storage, autosaveKeyFor('proj_test61'));
  check('61 recoverAutosave: khôi phục sau crash, đủ field', rec.recovered === true
    && rec.restoredFields === totalFields && rec.totalFields === totalFields
    && rec.project.id === 'proj_test61' && rec.project.clips.length === 2
    && JSON.stringify(rec.project.profile.bones) === JSON.stringify(HUMAN.bones),
    `restored ${rec.restoredFields}/${rec.totalFields} field, clips=${rec.project.clips.length}, ageMs=${rec.ageMs}`);
  const missing = recoverAutosave(storage, 'riga2-autosave-khong-co');
  check('61 recoverAutosave: không có autosave -> recovered=false', missing.recovered === false
    && missing.reason === 'no autosave found');
  storage.setItem('riga2-autosave-hong', '{json hong');
  const corrupt = recoverAutosave(storage, 'riga2-autosave-hong');
  check('61 recoverAutosave: autosave hỏng -> corrupt, không crash', corrupt.recovered === false
    && corrupt.corrupt === true, corrupt.reason);
  // Autosave lần 2 ghi đè lần 1 (cùng key): recovery lấy bản mới nhất.
  const project2 = makeFullProject();
  project2.name = 'Test61 Project v2';
  autosaveProject(storage, project2);
  const rec2 = recoverAutosave(storage, autosaveKeyFor('proj_test61'));
  check('61 autosave ghi đè: recovery lấy bản mới', rec2.recovered && rec2.project.name === 'Test61 Project v2');
}

// ------------------------------------------------------ 7: pose library ----
{
  const lib = createPoseLibrary();
  const pose = {
    hips: { rotDeg: [0, 0, 0], pos: [0, 0.92, 0] },
    upperArm_L: { rotDeg: [0, 0, -80], pos: [-0.53, 1.41, 0] },
    lowerArm_L: { rotDeg: [0, 0, -20] },
    upperLeg_L: { rotDeg: [-30, 0, 0] },
    lowerLeg_L: { rotDeg: [45, 0, 0] },
  };
  const ikState = {
    arm_L: { ikFk: 1, target: [-0.5, 1.2, 0.2], pole: [-0.4, 1.5, -0.3] },
    leg_L: { ikFk: 0, target: null, pole: null },
  };
  const saved = savePoseToLibrary(lib, 'WavePose', pose, { ikState, profileId: 'human' });
  check('61 savePoseToLibrary: pose + IK state', saved.boneCount === 5 && saved.hasIkState === true,
    `bones=${saved.boneCount}, hasIkState=${saved.hasIkState}`);
  const loaded = loadPoseFromLibrary(lib, 'WavePose');
  const err = measurePoseError(pose, loaded.pose);
  check('61 loadPoseFromLibrary: sai số góc khôi phục 0°', loaded.found && err.maxErrorDeg === 0
    && err.bonesCompared === 5 && loaded.ikState.arm_L.ikFk === 1
    && JSON.stringify(loaded.ikState.arm_L.target) === JSON.stringify([-0.5, 1.2, 0.2]),
    `maxError=${err.maxErrorDeg}°, bones=${err.bonesCompared}, ikFk arm_L=${loaded.ikState.arm_L.ikFk}`);
  // Đo sai số thật khi pose lệch: đổi 1 góc 2.5° -> maxError = 2.5°.
  const shifted = JSON.parse(JSON.stringify(pose));
  shifted.lowerArm_L.rotDeg[2] = -17.5;
  const err2 = measurePoseError(pose, shifted);
  check('61 measurePoseError: lệch 2.5° đo đúng 2.5°', err2.maxErrorDeg === 2.5 && err2.perBone.lowerArm_L === 2.5,
    `maxError=${err2.maxErrorDeg}°`);
  const notFound = loadPoseFromLibrary(lib, 'KhongCo');
  check('61 loadPoseFromLibrary: pose không có -> found=false', notFound.found === false);
  let threw = false;
  try { savePoseToLibrary(lib, 'Bad', { upperArm_L: { rotDeg: [0, 0] } }); } catch { threw = true; }
  check('61 savePoseToLibrary: rotDeg sai throw', threw);
}

// ------------------------------------------------------ 8: clip library ----
{
  const lib = createClipLibrary();
  const ikTargets = {
    Walk: {
      hand_L: { keys: [{ time: 0, pos: [-0.5, 1.2, 0.2] }, { time: 0.5, pos: [-0.45, 1.25, 0.25] }] },
      foot_L: { keys: [{ time: 0, pos: [-0.1, 0.03, 0] }] },
    },
  };
  const saved = saveClipToLibrary(lib, 'Walk', walkClip, { ikTargets: ikTargets.Walk });
  check('61 saveClipToLibrary: clip + IK target keys', saved.trackCount === Object.keys(walkClip.tracks).length
    && saved.frames === walkClip.tracks.hips.times.length && saved.hasIkTargets === true,
    `tracks=${saved.trackCount}, frames=${saved.frames}`);
  const loaded = loadClipFromLibrary(lib, 'Walk');
  const err = measureClipError(walkClip, loaded.clip);
  check('61 loadClipFromLibrary: sai số góc khôi phục 0°, đủ track/frame', loaded.found
    && err.maxErrorDeg === 0 && err.tracksCompared === Object.keys(walkClip.tracks).length
    && err.framesCompared === walkClip.tracks.hips.times.length
    && loaded.ikTargets.hand_L.keys.length === 2,
    `maxError=${err.maxErrorDeg}°, tracks=${err.tracksCompared}, frames=${err.framesCompared}, ikKeys hand_L=${loaded.ikTargets.hand_L.keys.length}`);
  // Clip lệch 1 góc ở 1 frame -> đo được.
  const shifted = JSON.parse(JSON.stringify(walkClip));
  shifted.tracks.upperLeg_L.rotationsDeg[3][0] += 3.25;
  const err2 = measureClipError(walkClip, shifted);
  check('61 measureClipError: lệch 3.25° đo đúng', err2.maxErrorDeg === 3.25,
    `maxError=${err2.maxErrorDeg}° (track ${Object.entries(err2.perTrack).find(([, v]) => v.maxErrorDeg === 3.25)?.[0]})`);
  const notFound = loadClipFromLibrary(lib, 'KhongCo');
  check('61 loadClipFromLibrary: clip không có -> found=false', notFound.found === false);
  let threw = false;
  try { saveClipToLibrary(lib, 'Bad', { name: 'Bad', fps: 30, duration: 1, tracks: {} }); } catch { threw = true; }
  check('61 saveClipToLibrary: clip rỗng track throw', threw);
}

// --------------------------------------------------------- 9: Spine 2D -----
{
  const spineJson = {
    skeleton: { spine: '3.8', hash: 'abc' },
    bones: [
      { name: 'root' }, { name: 'pelvis', parent: 'root' },
      { name: 'torso', parent: 'pelvis' }, { name: 'head', parent: 'torso' },
      { name: 'upper-arm-l', parent: 'torso' }, { name: 'thigh-l', parent: 'pelvis' },
      { name: 'weird-bone-xyz', parent: 'root' },
    ],
    slots: [{ name: 'body', bone: 'pelvis', attachment: 'body-img' }],
    skins: { default: {} },
    animations: { idle: {}, walk: {} },
  };
  const chk = checkSpine2dAsset(spineJson);
  check('61 checkSpine2dAsset: cấu trúc Spine hợp lệ', chk.structureOk === true
    && chk.bones === 7 && chk.slots === 1 && chk.animations === 2,
    `bones=${chk.bones}, slots=${chk.slots}, animations=${chk.animations}`);
  const map = mapSpineBonesToRiga(spineJson.bones.map((b) => b.name));
  check('61 mapSpineBonesToRiga: root->hips, pelvis->hips, weird unmapped',
    map.mapped.root === 'hips' && map.mapped.pelvis === 'hips'
    && map.mapped['upper-arm-l'] === 'upperArm_L' && map.unmapped.includes('weird-bone-xyz'),
    `mapped=${Object.keys(map.mapped).length}, unmapped=${map.unmapped.join(',')}`);
  const rep = spine2dPipelineReport(spineJson);
  check('61 spine2dPipelineReport: available=false + lý do thật', rep.available === false
    && rep.status === 'not-supported' && /không render/.test(rep.reason)
    && rep.whatMissing.length === 4 && rep.structure.structureOk === true,
    `status=${rep.status}, whatMissing=${rep.whatMissing.length} mục`);
  const repEmpty = spine2dPipelineReport(null);
  check('61 spine2dPipelineReport(null): vẫn false, không crash', repEmpty.available === false
    && repEmpty.structure === null);
  const bad = checkSpine2dAsset({ bones: [] });
  check('61 checkSpine2dAsset: bones rỗng -> structureOk=false', bad.structureOk === false
    && bad.errors.length > 0, bad.errors.join('; '));
}

// ------------------------------------------------------------------ summary ---
console.log('');
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
