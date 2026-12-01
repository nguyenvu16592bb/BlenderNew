// tests/test-62-63-e.mjs — RIGA 2.3 (nhóm E)
// Node, không browser, không three thật. Chạy: node tests/test-62-63-e.mjs
// Kiểm (đo được, không chỉ "tồn tại"):
//   62: thumbnail SVG thật (segments/joints/bytes), preview frames + hips travel,
//     GLB -> GLTF JSON (parse lại, đếm mesh/anim/image, buffer base64 đủ byte),
//     OBJ mesh thật (đếm v/f lại), morph deltas (áp lại khôi phục target),
//     quantize (sai số <= nửa bước), DEFLATE thật (byte sau < trước),
//     texture downscale (pixel giảm đúng tỉ lệ), pipeline packs 10 engine
//     (file/byte thật, JSON parse được, HTML chứa loader đúng engine).
//   63: mocap timeline (travel/khớp), camera sample (nội suy đúng số),
//     constraint timeline (đếm frame kẹp), audio peaks/onsets, presets,
//     morph curve sample, motion match (best đúng clip + score),
//     align axes/orientation/joint-positions/bind-pose (residual giảm),
//     rest pose match, hip align FK fallback, sniff ftyp/mvhd (duration thật),
//     image sequence gaps, fps từ timestamp, timecode round-trip,
//     sync offset/drift, NMS, hand/finger curl, face/eye, multi-person,
//     DLT (f + reprojection), floor fit (normal + residual), trajectory,
//     One Euro (jitter giảm), joint correction (kẹp offset), loop closure,
//     prediction (uncertainty tăng), segmentation/classification,
//     pose pops (frame/bone đúng), weight distribution (centroid),
//     skinning matrices (det~1), bind pose validate, LBS deform (disp + flipped),
//     joint collapse ratio, joint deformation test.
// Browser-only (canvas/getUserMedia/MediaRecorder): kiểm available:false ở node.

import {
  fkWorldPositions, sampleClipPose, projectPoseTo2D, buildThumbnailSvg, buildClipThumbnail,
  renderThumbnailToCanvas, buildAnimationPreview,
  parseGlbMinimal, glbToGltfJson, buildGltfJson,
  buildObjMesh, countObj,
  exportMorphTargets, applyMorphDeltas, morphTargetsToGltf,
  quantizeClip, measureJsonBytes, deflateBytes, compressExportPayload,
  downscalePixels, compressTextureData, compressTextureInBrowser, textureCompressionReport,
  ENGINE_PACKS, listEnginePipelinePacks, buildEnginePipelinePack,
  registerE23Panel as register62,
} from '../js/riga2/62-export-texture.js';
import {
  fkWorldMap, sampleClipPose63, solveLinear,
  buildMocapTimeline, buildCameraTimeline, sampleCameraAt,
  evaluateConstraintAt, buildConstraintTimeline, buildConstraintCurve,
  buildAudioTimeline, createTimelinePresetStore, TIMELINE_VIEW_PRESETS,
  buildMorphCurve, sampleMorphCurve, motionMatch,
  alignBoneAxes, matchBoneOrientations, matchJointPositions,
  buildRestPoseTPose, matchRestPose, buildBindPose, matchBindPoses, alignHips,
  sniffVideoContainer, parseVideoContainerMeta, decodeVideoMetadataInBrowser,
  buildImageSequence, decodeImageSequenceInBrowser,
  requestCameraInput, listCameraDevices,
  buildMocapReference, trimMocapFrames, trimVideoInBrowser,
  detectFpsFromFrames, formatTimecode, parseTimecode, syncVideoAudio,
  detectHumansFromBoxes, HAND_FINGERS, trackHandLandmarks, trackFingers,
  trackFaceLandmarks, trackEyes, trackMultiplePeople,
  calibrateCameraDLT, detectFloorPlaneFit, buildMotionTrajectory,
  oneEuroFilterSeries, filterPoseFrames, correctJointsConstrained,
  completeMotionLoop, predictMotionFrames, segmentMotionStates, classifyMotionExtended,
  detectPosePops, checkWeightDistribution, buildSkinningMatrices, validateSkinningMatrices,
  buildBindPoseData, validateBindPose, deformMeshLBS, detectJointCollapse, testJointDeformation,
  registerE23Panel as register63,
} from '../js/riga2/63-timeline-mocap.js';
import { PROFILE as HUMAN } from '../js/riga2/03-profiles-human.js';
import { buildWalkClip, buildIdleClip } from '../js/riga2/13-clip-idle-walk-run.js';

let pass = 0; let fail = 0;
function clone(v) { return JSON.parse(JSON.stringify(v)); }
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (cond) pass++; else fail++;
}

const walkClip = buildWalkClip(HUMAN);
const idleClip = buildIdleClip(HUMAN);
const midPose = sampleClipPose(walkClip, walkClip.duration / 2);

// ---------------------------------------------------------------- fixtures ---
function buildTestGlb() {
  const json = {
    asset: { version: '2.0', generator: 'test-62-63-e' },
    scene: 0, scenes: [{ nodes: [0] }],
    nodes: [{ name: 'Armature', children: [1] }, { name: 'hips', skin: 0 }, { name: 'Mesh', mesh: 0, skin: 0 }],
    skins: [{ joints: [1], skeleton: 1 }],
    meshes: [{ name: 'Body', primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }],
    materials: [{ name: 'Skin' }],
    images: [{ name: 'skin.png', mimeType: 'image/png', bufferView: 0 }],
    animations: [{ name: 'Walk', channels: [{ sampler: 0, target: { node: 1, path: 'rotation' } }], samplers: [] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 8, type: 'VEC3' }],
    bufferViews: [{ buffer: 0, byteLength: 96 }],
    buffers: [{ byteLength: 96 }],
  };
  const jsonBytes = new TextEncoder().encode(JSON.stringify(json));
  const jsonPad = (4 - (jsonBytes.length % 4)) % 4;
  const binBytes = new Uint8Array(96).fill(3);
  const totalLen = 12 + 8 + jsonBytes.length + jsonPad + 8 + binBytes.length;
  const out = new Uint8Array(totalLen);
  const view = new DataView(out.buffer);
  out.set([0x67, 0x6c, 0x54, 0x46], 0);
  view.setUint32(4, 2, true); view.setUint32(8, totalLen, true);
  view.setUint32(12, jsonBytes.length + jsonPad, true);
  out.set([0x4a, 0x53, 0x4f, 0x4e], 16);
  out.set(jsonBytes, 20);
  for (let i = 0; i < jsonPad; i++) out[20 + jsonBytes.length + i] = 0x20;
  const binOff = 20 + jsonBytes.length + jsonPad;
  view.setUint32(binOff, binBytes.length, true);
  out.set([0x42, 0x49, 0x4e, 0x00], binOff + 4);
  out.set(binBytes, binOff + 8);
  return out.buffer;
}
// Mesh hộp 8 đỉnh / 12 tam giác quanh hips (đủ để LBS + OBJ + weight).
const BOX_MESH = {
  vertices: [[-0.2, 0.8, -0.2], [0.2, 0.8, -0.2], [0.2, 1.2, -0.2], [-0.2, 1.2, -0.2],
    [-0.2, 0.8, 0.2], [0.2, 0.8, 0.2], [0.2, 1.2, 0.2], [-0.2, 1.2, 0.2]],
  faces: [[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6], [0, 4, 5], [0, 5, 1],
    [2, 6, 7], [2, 7, 3], [0, 3, 7], [0, 7, 4], [1, 5, 6], [1, 6, 2]],
};
const BOX_WEIGHTS = { vertices: BOX_MESH.vertices.map((v, i) => ({
  influences: i < 4
    ? [{ bone: 'hips', weight: 0.7 }, { bone: 'spine', weight: 0.3 }]
    : [{ bone: 'chest', weight: 0.6 }, { bone: 'spine', weight: 0.4 }],
})) };
// Bộ weight có chân (đỉnh dưới gắn upperLeg) để test biến dạng gối/khớp chân.
const BOX_WEIGHTS_LEGS = { vertices: BOX_MESH.vertices.map((v, i) => ({
  influences: i < 2
    ? [{ bone: 'upperLeg_L', weight: 0.6 }, { bone: 'hips', weight: 0.4 }]
    : i < 4
      ? [{ bone: 'upperLeg_R', weight: 0.6 }, { bone: 'hips', weight: 0.4 }]
      : [{ bone: 'chest', weight: 0.6 }, { bone: 'spine', weight: 0.4 }],
})) };
// Joint frames: 31 frame, 30 fps, hips tiến +Z, ankle trái/phải xen kẽ.
function buildJointFrames(n = 31, fps = 30) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = i / fps;
    const ph = (i / (n - 1)) * Math.PI * 2;
    out.push({ time: +t.toFixed(4), joints: {
      hips: [0, 0.95 + 0.02 * Math.sin(ph), i * 0.03],
      left_shoulder: [-0.2, 1.45, i * 0.03], right_shoulder: [0.2, 1.45, i * 0.03],
      left_wrist: [-0.25, 1.0 + 0.1 * Math.sin(ph), i * 0.03 + 0.05 * Math.sin(ph)],
      right_wrist: [0.25, 1.0 - 0.1 * Math.sin(ph), i * 0.03 - 0.05 * Math.sin(ph)],
      left_ankle: [-0.1, 0.02 + 0.08 * Math.max(0, Math.sin(ph)), i * 0.03],
      right_ankle: [0.1, 0.02 + 0.08 * Math.max(0, -Math.sin(ph)), i * 0.03],
    } });
  }
  return out;
}
const JOINTS = buildJointFrames();
// Video bytes: ftyp(isom) + mvhd version 0, timescale 1000, duration 10000 (=10 s).
function buildMp4Bytes() {
  const out = new Uint8Array(8 + 8 + 4 + 100);
  const view = new DataView(out.buffer);
  view.setUint32(0, 24, false); out.set([0x66, 0x74, 0x79, 0x70], 4); out.set([0x69, 0x73, 0x6f, 0x6d], 8);
  view.setUint32(24, 108, false); out.set([0x6d, 0x76, 0x68, 0x64], 28);
  out[32] = 0; // version 0
  view.setUint32(44, 1000, false); // timescale @ mvhd+12 -> off 32+12=44
  view.setUint32(48, 10000, false); // duration @ mvhd+16 -> off 48
  return out;
}

// ------------------------------------------------------- 62: thumbnail/preview ---
{
  const proj = projectPoseTo2D(HUMAN, midPose, { width: 160, height: 160 });
  check('62 projectPoseTo2D: đủ 21 khớp + 20 đoạn', proj.boneCount === 21 && proj.segments.length === 20,
    `joints=${proj.boneCount} segments=${proj.segments.length} scale=${proj.scale}`);
  const thumb = buildThumbnailSvg(HUMAN, midPose, { width: 160, height: 160 });
  check('62 thumbnail SVG thật: line+circle, byte > 0', thumb.format === 'svg' && thumb.bytes > 500
    && (thumb.svg.match(/<line/g) || []).length === 20 && (thumb.svg.match(/<circle/g) || []).length === 21,
    `segments=${thumb.segments} joints=${thumb.joints} bytes=${thumb.bytes}`);
  const ct = buildClipThumbnail(HUMAN, walkClip, { width: 160, height: 160 });
  check('62 clip thumbnail: đúng clip + thời điểm giữa', ct.clip === 'Walk' && Math.abs(ct.time - walkClip.duration / 2) < 0.01 && ct.bytes > 500,
    `clip=${ct.clip} t=${ct.time} bytes=${ct.bytes}`);
  const pv = buildAnimationPreview(HUMAN, walkClip, { frames: 5 });
  check('62 preview: 5 frame SVG + hips travel > 0', pv.frameCount === 5 && pv.hipsTravelM > 0.01 && pv.totalBytes > 2000,
    `frames=${pv.frameCount} hipsTravel=${pv.hipsTravelM} m bytes=${pv.totalBytes}`);
  const cv = renderThumbnailToCanvas(null, HUMAN, midPose);
  check('62 renderThumbnailToCanvas(null): available=false trung thực', cv.available === false, cv.reason);
}

// ---------------------------------------------------------------- 62: GLTF/OBJ ---
{
  const glb = buildTestGlb();
  const parsed = parseGlbMinimal(glb);
  check('62 parseGlbMinimal: magic + version + bin 96B', parsed.ok && parsed.magic === 'glTF' && parsed.version === 2 && parsed.binChunkBytes === 96,
    `total=${parsed.totalBytes} json=${parsed.jsonChunkBytes} bin=${parsed.binChunkBytes}`);
  const g = glbToGltfJson(glb);
  const rej = JSON.parse(g.text);
  check('62 glbToGltfJson: JSON parse lại, đếm đủ', g.ok && g.counts.meshes === 1 && g.counts.animations === 1 && g.counts.images === 1
    && g.embeddedBuffers.length === 1 && g.embeddedBuffers[0].bytes === 96 && rej.buffers[0].uri.startsWith('data:'),
    `bytes=${g.bytes} glb=${g.glbBytes} meshes=${g.counts.meshes} anims=${g.counts.animations} images=${g.counts.images}`);
  const b2 = buildGltfJson(rej, [new Uint8Array(96).fill(3)]);
  check('62 buildGltfJson: parse lại được + đếm đủ', b2.ok && b2.counts.meshes === 1 && b2.counts.animations === 1,
    `bytes=${b2.bytes}`);
  const bad = glbToGltfJson(new Uint8Array([1, 2, 3]).buffer);
  check('62 glbToGltfJson(bytes rác): ok=false, không crash', bad.ok === false && bad.errors.length > 0);
  const obj = buildObjMesh(BOX_MESH, { name: 'Box' });
  const counts = countObj(obj.text);
  check('62 buildObjMesh: v/f đếm lại khớp', obj.ok && obj.vertices === 8 && obj.faces === 12 && counts.v === 8 && counts.f === 12,
    `verts=${obj.vertices} faces=${obj.faces} bytes=${obj.bytes}`);
  const objNoMesh = buildObjMesh(null);
  check('62 buildObjMesh(null): available=false + lý do', objNoMesh.available === false && /mesh data/.test(objNoMesh.reason));
  const objBad = buildObjMesh({ vertices: [[0, 0, 0]], faces: [[0, 5, 6]] });
  check('62 buildObjMesh(face sai index): badFaces=1', objBad.badFaces === 1 && objBad.faces === 0);
}

// ----------------------------------------------------------------- 62: morph ---
{
  const base = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const target = [[0, 0, 0], [1.1, 0, 0], [0, 1.2, 0], [0, 0, 1]];
  const m = exportMorphTargets([{ name: 'Smile', weight: 0.8, baseVertices: base, targetVertices: target }]);
  check('62 exportMorphTargets: 1 morph, 2 đỉnh dịch, maxDelta 0.2', m.ok && m.morphCount === 1
    && m.morphs[0].movedVertices === 2 && Math.abs(m.morphs[0].maxDeltaM - 0.2) < 1e-6,
    `moved=${m.morphs[0].movedVertices} maxDelta=${m.morphs[0].maxDeltaM} bytes=${m.bytes}`);
  const applied = applyMorphDeltas(base, m.morphs[0], 1);
  const err = Math.max(...applied.flatMap((v, i) => v.map((x, k) => Math.abs(x - target[i][k]))));
  check('62 applyMorphDeltas: khôi phục đúng target (err 0)', err < 1e-6, `maxErr=${err}`);
  const gltf = morphTargetsToGltf(m);
  check('62 morphTargetsToGltf: accessor VEC3 float32, byteLength đúng', gltf.ok && gltf.targets[0].accessor.count === 4
    && gltf.targets[0].byteLength === 48 && gltf.targets[0].accessor.componentType === 5126,
    `byteLength=${gltf.targets[0].byteLength}`);
  const mEmpty = exportMorphTargets([]);
  check('62 exportMorphTargets([]): available=false trung thực', mEmpty.available === false);
}

// ------------------------------------------------------ 62: compression/texture ---
{
  const q = quantizeClip(walkClip, { rotStepDeg: 0.05, posStepM: 0.0005 });
  check('62 quantizeClip: sai số <= nửa bước', q.maxRotErrorDeg <= 0.025 + 1e-9 && q.maxPosErrorM <= 0.00025 + 1e-9 && q.quantizedKeys > 100,
    `keys=${q.quantizedKeys} rotErr=${q.maxRotErrorDeg}° posErr=${q.maxPosErrorM} m`);
  const mb = measureJsonBytes({ a: 1 });
  check('62 measureJsonBytes: byte đúng', mb.bytes === 7, `bytes=${mb.bytes} text=${mb.text}`);
  const def = await deflateBytes(JSON.stringify(walkClip));
  check('62 deflateBytes: DEFLATE thật, byte sau < trước', def.available === true && def.bytesAfter < def.bytesBefore && def.ratio < 1,
    `before=${def.bytesBefore} after=${def.bytesAfter} ratio=${def.ratio} saved=${def.savedPct}%`);
  const comp = await compressExportPayload(walkClip);
  check('62 compressExportPayload: totalRatio < 1 + draco báo rõ', comp.totalRatio !== null && comp.totalRatio < 1
    && comp.deflate.available === true && comp.dracoMeshopt.available === false,
    `jsonBefore=${comp.jsonBytesBefore} totalRatio=${comp.totalRatio} savedPct=${comp.deflate.savedPct}%`);
  const px = new Uint8ClampedArray(4 * 4 * 4);
  for (let i = 0; i < 16; i++) { px[i * 4] = i * 16; px[i * 4 + 1] = 255 - i * 16; px[i * 4 + 2] = 128; px[i * 4 + 3] = 255; }
  const down = downscalePixels(px, 4, 4, 2);
  check('62 downscalePixels 4x4->2x2: đúng kích thước + giá trị trung bình', down.scaled && down.width === 2 && down.height === 2
    && down.pixels.length === 16 && Math.abs(down.pixels[0] - 40) < 2,
    `w=${down.width} h=${down.height} px0r=${down.pixels[0]} scale=${down.scale}`);
  const same = downscalePixels(px, 4, 4, 8);
  check('62 downscalePixels (maxDim lớn hơn): không upscale', same.scaled === false && same.width === 4);
  const tex = compressTextureData(px, 4, 4, { maxDim: 2, format: 'webp' });
  check('62 compressTextureData: pixel 16->4, ratio ước tính < 1', tex.after.pixels === 4 && tex.after.estimatedRatio < 1,
    `before=${tex.before.pixels}px after=${tex.after.pixels}px estRatio=${tex.after.estimatedRatio}`);
  const texB = await compressTextureInBrowser(null);
  check('62 compressTextureInBrowser(null): available=false ở node', texB.available === false);
  const rep = textureCompressionReport();
  check('62 textureCompressionReport: WebP có, KTX2 false trung thực', rep.available === true && rep.basisKtx2.available === false
    && /không có sẵn/.test(rep.basisKtx2.reason));
}

// ------------------------------------------------------------ 62: engine packs ---
{
  const list = listEnginePipelinePacks();
  check('62 listEnginePipelinePacks: đủ 10 engine', list.length === 10 && list.includes('three.js') && list.includes('spine-2d'),
    list.join(','));
  const mesh = { vertices: BOX_MESH.vertices, faces: BOX_MESH.faces };
  for (const engine of ENGINE_PACKS) {
    const pack = buildEnginePipelinePack(engine, { name: 'hero', profile: HUMAN, clips: [walkClip, idleClip], glbFileName: 'hero.glb', mesh, frames: [{ width: 160, height: 160 }, { width: 160, height: 160 }] });
    check(`62 pack ${engine}: file + byte > 0`, pack.fileCount >= 1 && pack.totalBytes > 200,
      `${pack.fileCount} file, ${pack.totalBytes} byte, warnings=${pack.warnings.length}`);
  }
  const three = buildEnginePipelinePack('three.js', { name: 'hero', profile: HUMAN, clips: [walkClip], glbFileName: 'hero.glb' });
  check('62 pack three.js: HTML chứa GLTFLoader + importmap', three.files[0].text.includes('GLTFLoader') && three.files[0].text.includes('importmap') && three.files[0].text.includes('hero.glb'));
  const spine = buildEnginePipelinePack('spine-2d', { name: 'hero', profile: HUMAN, clips: [walkClip], glbFileName: 'hero.glb' });
  const spineJson = JSON.parse(spine.files[0].text);
  check('62 pack spine-2d: JSON parse được, 22 bones (root+21), có animation Walk', spineJson.bones.length === 22 && spineJson.animations.Walk && spineJson.skeleton.spine === '3.8',
    `bones=${spineJson.bones.length} anims=${Object.keys(spineJson.animations).join(',')}`);
  const godot = buildEnginePipelinePack('godot', { name: 'hero', profile: HUMAN, clips: [walkClip], glbFileName: 'hero.glb' });
  check('62 pack godot: .import + GDScript load', godot.files.some((f) => f.path.endsWith('.import') && f.text.includes('importer="gltf"'))
    && godot.files.some((f) => f.path.endsWith('.gd') && f.text.includes('AnimationPlayer')));
  const unity = buildEnginePipelinePack('unity', { name: 'hero', profile: HUMAN, clips: [walkClip], glbFileName: 'hero.glb' });
  const uMap = JSON.parse(unity.files.find((f) => f.path.endsWith('.json')).text);
  check('62 pack unity: C# UniGLTF + humanoid mapping 21 xương', unity.files.some((f) => f.text.includes('UniGLTF'))
    && Object.keys(uMap.boneMapping).length === 21, `bones=${Object.keys(uMap.boneMapping).length}`);
  const unreal = buildEnginePipelinePack('unreal', { name: 'hero', profile: HUMAN, clips: [walkClip], glbFileName: 'hero.glb' });
  check('62 pack unreal: python import + settings cm/scale 100', unreal.files.some((f) => f.text.includes('AssetImportTask'))
    && unreal.files.some((f) => f.text.includes('"scale": 100')));
  const webgl = buildEnginePipelinePack('webgl', { name: 'hero', profile: HUMAN, clips: [walkClip], mesh });
  check('62 pack webgl: viewer chứa WebGL + 8 verts', webgl.files[0].text.includes('getContext(\'webgl\')') && webgl.files[0].text.includes('8 verts'));
  const webglNoMesh = buildEnginePipelinePack('webgl', { name: 'hero', profile: HUMAN, clips: [walkClip] });
  check('62 pack webgl (không mesh): warning rõ, không bịa mesh', webglNoMesh.warnings.length > 0 && webglNoMesh.warnings.some((w) => /0 tam giác/.test(w)));
  const webgpu = buildEnginePipelinePack('webgpu', { name: 'hero', profile: HUMAN, clips: [walkClip], mesh });
  check('62 pack webgpu: WGSL + navigator.gpu', webgpu.files[0].text.includes('navigator.gpu') && webgpu.files[0].text.includes('@vertex'));
  const pixi = buildEnginePipelinePack('pixijs', { name: 'hero', profile: HUMAN, clips: [walkClip], frames: [{ width: 160, height: 160 }, { width: 160, height: 160 }] });
  const sheet = JSON.parse(pixi.files.find((f) => f.path.endsWith('.json')).text);
  check('62 pack pixijs: spritesheet 2 frame + meta', Object.keys(sheet.frames).length === 2 && sheet.meta.image === 'hero-sheet.png',
    `frames=${Object.keys(sheet.frames).length}`);
  const bab = buildEnginePipelinePack('babylon.js', { name: 'hero', profile: HUMAN, clips: [walkClip], glbFileName: 'hero.glb' });
  check('62 pack babylon: SceneLoader.ImportMesh', bab.files[0].text.includes('SceneLoader.ImportMesh') && bab.files[0].text.includes('hero.glb'));
  const pc = buildEnginePipelinePack('playcanvas', { name: 'hero', profile: HUMAN, clips: [walkClip], glbFileName: 'hero.glb' });
  check('62 pack playcanvas: app JSON + loader loadFromUrl', JSON.parse(pc.files.find((f) => f.path.endsWith('.json')).text).glb === 'hero.glb'
    && pc.files.some((f) => f.text.includes('loadFromUrl')));
  let threw = false;
  try { buildEnginePipelinePack('nope', {}); } catch { threw = true; }
  check('62 pack engine lạ: throw', threw);
  const r62 = register62(null, {});
  check('62 registerE23Panel(null): mounted=false ở node', r62.mounted === false);
}

// ------------------------------------------------------------ 63: timeline ---
{
  const tl = buildMocapTimeline(JOINTS);
  check('63 buildMocapTimeline: 31 frame, 7 khớp, travel hips > 0', tl.frameCount === 31 && tl.joints.length === 7
    && tl.tracks.hips.travelM > 0.5 && tl.duration === 1,
    `frames=${tl.frameCount} dur=${tl.duration} hipsTravel=${tl.tracks.hips.travelM} total=${tl.totalTravelM}`);
  const cam = buildCameraTimeline([
    { time: 0, pos: [0, 1, 3], target: [0, 1, 0], fov: 45 },
    { time: 2, pos: [2, 1, 3], target: [0, 1, 0], fov: 60 },
  ]);
  const s1 = sampleCameraAt(cam, 1);
  check('63 sampleCameraAt giữa 2 key: nội suy đúng', s1.pos[0] === 1 && s1.fov === 52.5 && s1.blend === 0.5,
    `pos=${s1.pos} fov=${s1.fov}`);
  const s0 = sampleCameraAt(cam, 0);
  check('63 sampleCameraAt key đầu: đúng key', s0.pos[0] === 0 && s0.fov === 45);
  const ctl = buildConstraintTimeline(
    [{ type: 'limit-rotation', bone: 'upperArm_L', axis: 'z', min: -90, max: 90 }],
    walkClip, HUMAN);
  check('63 constraint timeline: frames = clip, có values', ctl.frameCount > 10 && ctl.tracks[0].values.length === ctl.frameCount
    && ctl.tracks[0].values.every((v) => v.value >= -90 && v.value <= 90),
    `frames=${ctl.frameCount} clamped=${ctl.totalClampedFrames}`);
  const ev = evaluateConstraintAt({ type: 'copy-rotation', bone: 'hand_L', source: 'lowerArm_L', influence: 0.5 },
    { lowerArm_L: { rotDeg: [0, 0, 40] }, hand_L: { rotDeg: [0, 0, 0] } }, HUMAN);
  check('63 copy-rotation influence 0.5: 40 -> 20', ev.value[2] === 20, `value=${ev.value}`);
  const evLim = evaluateConstraintAt({ type: 'limit-rotation', bone: 'upperArm_L', axis: 'z', min: -90, max: 90 },
    { upperArm_L: { rotDeg: [0, 0, 150] } }, HUMAN);
  check('63 limit-rotation 150 -> kẹp 90 + clamped=true', evLim.value === 90 && evLim.clamped === true, `value=${evLim.value}`);
  const cc = buildConstraintCurve({ type: 'limit-rotation', bone: 'upperArm_L', axis: 'z', min: -90, max: 90 }, walkClip, HUMAN);
  check('63 constraint curve: đủ frame + kind đúng', cc.curve.length === ctl.frameCount && cc.kind === 'constraint-curve');
  // Audio: 1 s sine 440 Hz, burst ở giữa.
  const samples = new Float32Array(44100);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.sin(2 * Math.PI * 440 * i / 44100) * (i > 20000 && i < 25000 ? 0.9 : 0.1);
  const au = buildAudioTimeline(samples, 44100, { buckets: 44 });
  check('63 audio timeline: 44 bucket, onset ở burst, maxPeak ~0.9', au.buckets === 44 && au.onsetCount >= 1 && au.maxPeak > 0.8,
    `buckets=${au.buckets} onsets=${au.onsetCount} maxPeak=${au.maxPeak} dur=${au.duration}`);
  const store = createTimelinePresetStore();
  store.savePreset('animator', TIMELINE_VIEW_PRESETS.animator);
  check('63 preset store: save/list/load/apply', store.listPresets().includes('animator')
    && store.loadPreset('animator').found === true
    && store.applyPreset({ view: 'x' }, 'animator').state.view === 'dope'
    && store.applyPreset({}, 'nope').applied === false);
  const mc = buildMorphCurve({ Smile: [{ time: 0, weight: 0 }, { time: 0.5, weight: 1 }, { time: 1, weight: 0 }] });
  check('63 morph curve: maxWeight 1 + sample giữa = 1', mc.curves.Smile.maxWeight === 1 && sampleMorphCurve(mc.curves.Smile, 0.5) === 1
    && sampleMorphCurve(mc.curves.Smile, 0.25) === 0.5, `sample0.25=${sampleMorphCurve(mc.curves.Smile, 0.25)}`);
  const qPose = sampleClipPose63(walkClip, 0.3);
  const mm = motionMatch({ pose: qPose, rootVel: [0, 0], rootPos: [0, 0] }, [{ name: 'Walk', clip: walkClip }, { name: 'Idle', clip: idleClip }]);
  check('63 motionMatch: best là Walk @ ~0.3s, score nhỏ', mm.best.clip === 'Walk' && Math.abs(mm.best.time - 0.3) < 0.15 && mm.best.score < 5,
    `best=${mm.best.clip}@${mm.best.time}s score=${mm.best.score} searched=${mm.searched}`);
}

// ------------------------------------------------------------ 63: retarget ---
{
  // Source: hinge trục z ở lowerArm_L; target: đổi thành x để test align.
  const srcP = clone(HUMAN);
  const dstP = clone(HUMAN);
  const armL = dstP.bones.find((b) => b.name === 'lowerArm_L');
  armL.hingeAxis = 'x';
  const al = alignBoneAxes(srcP, dstP);
  check('63 alignBoneAxes: sửa 1 xương lệch trục, roll +90', al.correctedCount === 1 && al.corrections[0].bone === 'lowerArm_L'
    && al.corrections[0].rollDeltaDeg === 90, `corrected=${al.correctedCount}`);
  const al2 = alignBoneAxes(srcP, clone(HUMAN));
  check('63 alignBoneAxes (đã khớp): corrected=0', al2.correctedCount === 0);
  // Orientation: xoay pos upperArm_L đích 30° quanh Y rồi match lại.
  const dstO = clone(HUMAN);
  const ua = dstO.bones.find((b) => b.name === 'upperArm_L');
  ua.pos = [Math.cos(0.5) * ua.pos[0], ua.pos[1], -Math.sin(0.5) * ua.pos[0]];
  const mo = matchBoneOrientations(HUMAN, dstO);
  check('63 matchBoneOrientations: residual sau < trước', mo.residualAfter.meanDeg < mo.residualBefore.meanDeg && mo.fixedCount >= 1,
    `before=${mo.residualBefore.meanDeg}° after=${mo.residualAfter.meanDeg}° fixed=${mo.fixedCount}`);
  const mj = matchJointPositions(walkClip, HUMAN, clone(HUMAN));
  check('63 matchJointPositions (cùng profile): residual sau ≈ 0', mj.residualAfterM.mean < 0.001 && mj.jointCount === 21,
    `before=${mj.residualBeforeM.mean} after=${mj.residualAfterM.mean} joints=${mj.jointCount}`);
  const rp = matchRestPose(HUMAN, HUMAN);
  check('63 matchRestPose (cùng profile): matched=0 delta, maxDelta 0', rp.matchedBones === 0 && rp.maxDeltaDeg === 0);
  const restSrc = buildRestPoseTPose(HUMAN);
  check('63 buildRestPoseTPose: tay ngang 90°', restSrc.upperArm_L.rotDeg[2] === 90 && restSrc.upperArm_R.rotDeg[2] === -90);
  const bp = buildBindPose(HUMAN);
  check('63 buildBindPose: 21 xương', bp.boneCount === 21 && bp.bind.hips);
  const mb = matchBindPoses(HUMAN, HUMAN);
  check('63 matchBindPoses (cùng profile): delta 0', mb.meanPosDeltaM === 0 && mb.maxRotDeltaDeg === 0 && mb.mappedBones === 21);
  const shifted = clone(HUMAN);
  shifted.bones.find((b) => b.name === 'head').pos = [0, 0.5, 0];
  const mb2 = matchBindPoses(HUMAN, shifted);
  check('63 matchBindPoses (head lệch): maxPosDelta > 0', mb2.maxPosDeltaM > 0.1, `maxPos=${mb2.maxPosDeltaM} meanRot=${mb2.meanRotDeltaDeg}`);
  const noPosClip = clone(walkClip);
  for (const tr of Object.values(noPosClip.tracks)) delete tr.positions;
  const ha = alignHips(noPosClip, HUMAN);
  check('63 alignHips (không positions): FK fallback aligned=true + offset số', ha.aligned === true && ha.method === 'fk-fallback'
    && Array.isArray(ha.hipsOffset) && ha.hipsOffset.length === 3, `offset=${ha.hipsOffset}`);
  const ha2 = alignHips(walkClip, HUMAN);
  check('63 alignHips (có positions): aligned=true + meanShift số', ha2.aligned === true && ha2.method === 'positions'
    && isFinite(ha2.meanShiftM.x), `shift=${JSON.stringify(ha2.meanShiftM)}`);
}

// ------------------------------------------------------------ 63: video/mocap ---
{
  const sniff = sniffVideoContainer(buildMp4Bytes());
  check('63 sniffVideoContainer: mp4/isom', sniff.format === 'mp4' && sniff.brand === 'isom' && sniff.supported === true);
  const meta = parseVideoContainerMeta(buildMp4Bytes());
  check('63 parseVideoContainerMeta: duration 10 s từ mvhd', meta.durationS === 10 && meta.timescale === 1000,
    `dur=${meta.durationS} ts=${meta.timescale}`);
  const webm = new Uint8Array([0x1A, 0x45, 0xDF, 0xA3, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08]);
  check('63 sniffVideoContainer: webm EBML', sniffVideoContainer(webm).format === 'webm');
  check('63 sniffVideoContainer: byte rác -> format null', sniffVideoContainer(new Uint8Array(20).fill(0)).format === null);
  const seq = buildImageSequence([
    { name: 'frame_0001.png', width: 640, height: 480 }, { name: 'frame_0002.png', width: 640, height: 480 },
    { name: 'frame_0005.png', width: 640, height: 480 },
  ]);
  check('63 buildImageSequence: gap 0003-0004 (missing 2)', seq.frameCount === 3 && seq.missingFrames === 2 && seq.gaps.length === 1,
    `gaps=${JSON.stringify(seq.gaps)}`);
  const seq2 = buildImageSequence([{ name: 'a.png' }, { name: 'b.png' }]);
  check('63 buildImageSequence (không số): unindexed=2', seq2.unindexed === 2);
  const ref = buildMocapReference({ name: 'v.mp4', durationS: 1, width: 1280, height: 720 }, JOINTS, { fps: 30 });
  check('63 buildMocapReference: coverage 31/30 ≈ 1, hips 100%', ref.coverage !== null && ref.coverage > 0.9 && ref.hipsPresentRatio === 1,
    `coverage=${ref.coverage} expected=${ref.expectedFrames}`);
  const trim = trimMocapFrames(JOINTS, 0.2, 0.5);
  check('63 trimMocapFrames [0.2,0.5]: giữ 10 frame, time reset 0', trim.keptCount === 10 && trim.frames[0].time === 0
    && trim.newDurationS === 0.3, `kept=${trim.keptCount} dropped=${trim.droppedCount} dur=${trim.newDurationS}`);
  const fpsR = detectFpsFromFrames(JOINTS.map((f) => f.time));
  check('63 detectFpsFromFrames: ~30 fps từ timestamp', Math.abs(fpsR.fps - 30) < 0.1 && fpsR.confident === true, `fps=${fpsR.fps} jitter=${fpsR.jitterRatio}`);
  const fpsBad = detectFpsFromFrames([0, 1]);
  check('63 detectFpsFromFrames (2 stamp): fps null + lý do', fpsBad.fps === null && fpsBad.confident === false);
  check('63 timecode round-trip 29.97: frame 1800 -> 00:01:00:00', formatTimecode(1800, 29.97) === '00:01:00:00'
    && parseTimecode('00:01:00:00', 29.97).frame === 1800);
  check('63 parseTimecode HH:MM:SS:FF -> giây', parseTimecode('00:00:01:15', 30).seconds === 1.5);
  const sync = syncVideoAudio([0, 1, 2, 3], [0.05, 1.05, 2.05, 3.05]);
  check('63 syncVideoAudio: offset 0.05, drift 0', sync.offsetS === 0.05 && sync.driftS === 0 && sync.inSync === false,
    `offset=${sync.offsetS} drift=${sync.driftS}`);
  const sync2 = syncVideoAudio([0, 1, 2], [0.01, 1.01, 2.01]);
  check('63 syncVideoAudio (offset 0.01): inSync=true', sync2.inSync === true);
  const humans = detectHumansFromBoxes([
    { x: 0, y: 0, w: 100, h: 200, score: 0.9 }, { x: 10, y: 10, w: 95, h: 190, score: 0.8 },
    { x: 300, y: 0, w: 80, h: 160, score: 0.7 },
  ]);
  check('63 detectHumansFromBoxes: NMS 3 -> 2 người', humans.count === 2 && humans.suppressed === 1, `count=${humans.count}`);
  // Tay duỗi: wrist(0,0,0), MCP(0,1,0), PIP(0,2,0), TIP(0,3,0) -> curl ~0.
  const straightHand = Array.from({ length: 21 }, (_, i) => [0, i * 0.2, 0]);
  const hand = trackHandLandmarks(straightHand);
  check('63 trackHandLandmarks (tay duỗi): 5 ngón, curl ~0', hand.available === true && Object.keys(hand.fingers).length === 5
    && Math.abs(hand.fingers.index.curlDeg) < 1, `indexCurl=${hand.fingers.index.curlDeg}`);
  const fingers = trackFingers(straightHand);
  check('63 trackFingers: index extended', fingers.fingers.index.state === 'extended');
  const face = trackFaceLandmarks({ eyeLTop: [0, 1, 0], eyeLBot: [0, 0.9, 0], eyeLIn: [0, 0.95, 0], eyeLOut: [1, 0.95, 0], eyeRTop: [2, 1, 0], eyeRBot: [2, 0.9, 0], mouthTop: [1, 0.5, 0], mouthBot: [1, 0.3, 0], mouthL: [0.8, 0.4, 0], mouthR: [1.2, 0.4, 0] });
  check('63 trackFaceLandmarks: mouthOpenRatio 0.5', face.available === true && Math.abs(face.mouthOpenRatio - 0.5) < 0.01,
    `mouthOpen=${face.mouthOpen} ratio=${face.mouthOpenRatio}`);
  const faceBad = trackFaceLandmarks([1, 2, 3]);
  check('63 trackFaceLandmarks (thiếu điểm): available=false', faceBad.available === false);
  const eyes = trackEyes({ irisL: [0.5, 0.5], cornerLIn: [0, 0.5], cornerLOut: [1, 0.5], irisR: [0.5, 0.5], cornerRIn: [0, 0.5], cornerROut: [1, 0.5] });
  check('63 trackEyes (nhìn giữa): gaze ~0, direction center', eyes.available === true && eyes.gazeAvg[0] === 0 && eyes.direction === 'center');
  const eyesR = trackEyes({ irisL: [0.9, 0.5], cornerLIn: [0, 0.5], cornerLOut: [1, 0.5], irisR: [0.9, 0.5], cornerRIn: [0, 0.5], cornerROut: [1, 0.5] });
  check('63 trackEyes (nhìn phải): direction right', eyesR.direction === 'right' && eyesR.gazeAvg[0] === 0.8);
  const multi = trackMultiplePeople([
    { time: 0, boxes: [{ x: 0, y: 0, w: 50, h: 100 }, { x: 300, y: 0, w: 50, h: 100 }] },
    { time: 0.033, boxes: [{ x: 5, y: 0, w: 50, h: 100 }, { x: 305, y: 0, w: 50, h: 100 }] },
    { time: 0.066, boxes: [{ x: 10, y: 0, w: 50, h: 100 }] },
  ]);
  check('63 trackMultiplePeople: 2 người, ID ổn định', multi.personCount === 2
    && multi.frames[1].people[0].personId === multi.frames[0].people[0].personId,
    `persons=${multi.personCount} continuity=${multi.continuity}`);
  // DLT: P thật f=500, cx=640, cy=360, R=I, t=[0,0,3].
  const P3 = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [1, 0, 1], [0, 1, 1], [1, 1, 1], [0.5, 0.5, 0.5], [2, 0, 0]];
  const P2 = P3.map(([X, Y, Z]) => [640 + 500 * X / (Z + 3), 360 + 500 * Y / (Z + 3)]);
  const dlt = calibrateCameraDLT(P2, P3);
  check('63 calibrateCameraDLT: f ≈ 500, reprojection < 1 px', dlt.ok === true && Math.abs(dlt.focalLengthPx - 500) < 5
    && dlt.reprojectionErrorPx.mean < 1, `f=${dlt.focalLengthPx} errMean=${dlt.reprojectionErrorPx.mean}px max=${dlt.reprojectionErrorPx.max}px`);
  const dltFew = calibrateCameraDLT([[0, 0]], [[0, 0, 0]]);
  check('63 calibrateCameraDLT (<6 điểm): ok=false', dltFew.ok === false);
  const floorPts = [];
  for (let ix = 0; ix < 4; ix++) for (let iz = 0; iz < 3; iz++)
    floorPts.push([ix * 0.3, 0.01 * Math.sin(ix + iz), iz * 0.25]);
  const fl = detectFloorPlaneFit(floorPts);
  check('63 detectFloorPlaneFit: normal ~[0,1,0], residual < 0.02', fl.ok === true && Math.abs(fl.normal[1]) > 0.95
    && fl.residualM.mean < 0.02, `normal=${fl.normal} residualMean=${fl.residualM.mean}`);
  const traj = buildMotionTrajectory(JOINTS.map((f) => f.joints.hips), { times: JOINTS.map((f) => f.time) });
  check('63 buildMotionTrajectory: path ~0.9 m, start/end đúng', traj.points === 31 && traj.pathLengthM > 0.8 && traj.pathLengthM < 1.0
    && traj.displacementM > 0.85, `path=${traj.pathLengthM} disp=${traj.displacementM} turning=${traj.turningCount}`);
  const noisy = JOINTS.map((f) => ({ ...f, joints: { ...f.joints, hips: [f.joints.hips[0] + (Math.random() - 0.5) * 0.02, f.joints.hips[1], f.joints.hips[2]] } }));
  const filt = filterPoseFrames(noisy, { method: 'one-euro', minCutoff: 0.5 });
  check('63 filterPoseFrames One Euro: jitter giảm', filt.jitterAfterM < filt.jitterBeforeM && filt.jitterReductionPct > 0,
    `before=${filt.jitterBeforeM} after=${filt.jitterAfterM} reduction=${filt.jitterReductionPct}%`);
  const corr = correctJointsConstrained(JOINTS, [{ joint: 'hips', frameStart: 0, frameEnd: 5, offset: [0.5, 0, 0] }], HUMAN);
  check('63 correctJointsConstrained: offset kẹp 0.15 (0.5 -> 0.15), 6 mẫu sửa', corr.correctedSamples === 6 && corr.clampedCorrections === 1
    && Math.abs(corr.frames[0].joints.hips[0] - (JOINTS[0].joints.hips[0] + 0.15)) < 0.01,
    `corrected=${corr.correctedSamples} clamped=${corr.clampedCorrections}`);
  const loop = completeMotionLoop(JOINTS, { extraFrames: 10 });
  check('63 completeMotionLoop: +10 frame, closure sau < trước', loop.addedFrames === 10 && loop.frames.length === 41
    && loop.closureErrorAfterM < loop.closureErrorBeforeM,
    `before=${loop.closureErrorBeforeM} after=${loop.closureErrorAfterM}`);
  const pred = predictMotionFrames(JOINTS, 5);
  check('63 predictMotionFrames: 5 bước, uncertainty tăng', pred.frames.length === 5
    && pred.frames[4].uncertaintyM > pred.frames[0].uncertaintyM && /KHÔNG phải model AI/.test(pred.model),
    `unc0=${pred.frames[0].uncertaintyM} unc4=${pred.frames[4].uncertaintyM}`);
  const seg = segmentMotionStates(JOINTS);
  check('63 segmentMotionStates: có segment walk', seg.segmentCount >= 1 && seg.segments.some((s) => s.label === 'walk'),
    `segments=${seg.segments.map((s) => s.label + ':' + s.frames).join(',')}`);
  const cls = classifyMotionExtended(JOINTS);
  check('63 classifyMotionExtended: walk (hips travel ~0.9 m)', cls.label === 'walk',
    `label=${cls.label} hipsTravel=${cls.features.hipsTravelM}`);
  const idleFrames = buildJointFrames(31).map((f) => ({ ...f, joints: { ...f.joints, hips: [0, 0.95, 0] } }));
  const clsIdle = classifyMotionExtended(idleFrames);
  check('63 classifyMotionExtended (đứng yên): idle', clsIdle.label === 'idle' || clsIdle.label === 'gesture',
    `label=${clsIdle.label}`);
  const decVid = await decodeVideoMetadataInBrowser(null);
  check('63 decodeVideoMetadataInBrowser(null): available=false ở node', decVid.available === false);
  const decImg = await decodeImageSequenceInBrowser([]);
  check('63 decodeImageSequenceInBrowser([]): available=false ở node', decImg.available === false);
  const camReq = await requestCameraInput();
  check('63 requestCameraInput: available=false ở node', camReq.available === false);
  const camList = await listCameraDevices();
  check('63 listCameraDevices: available=false ở node', camList.available === false);
  const trimVid = await trimVideoInBrowser(null, 0, 1);
  check('63 trimVideoInBrowser(null): available=false ở node', trimVid.available === false);
}

// --------------------------------------------------------- 63: validation ---
{
  const pops = detectPosePops(walkClip, { thresholdDegPerFrame: 25 });
  check('63 detectPosePops: có maxJump đo được + events là mảng', pops.maxJump.jumpDeg >= 0 && Array.isArray(pops.events)
    && pops.maxJump.bone !== null, `maxJump=${pops.maxJump.jumpDeg}° ${pops.maxJump.bone} f${pops.maxJump.frame} pops=${pops.popCount}`);
  // Clip pop nhân tạo: nhảy 60° ở frame 5.
  const popClip = clone(walkClip);
  const tr = popClip.tracks.lowerArm_L;
  tr.rotationsDeg[5] = [tr.rotationsDeg[5][0], tr.rotationsDeg[5][1], tr.rotationsDeg[5][2] + 60];
  const pops2 = detectPosePops(popClip, { thresholdDegPerFrame: 25 });
  check('63 detectPosePops (pop 60° nhân tạo): bắt đúng frame 5', pops2.popCount >= 1
    && pops2.events.some((e) => e.bone === 'lowerArm_L' && e.frame === 5),
    `pops=${pops2.popCount}`);
  const wd = checkWeightDistribution(BOX_WEIGHTS, BOX_MESH, HUMAN, { maxCentroidDistM: 0.4 });
  check('63 checkWeightDistribution: 3 xương, centroid gần xương', wd.available === true && wd.bones.length === 3
    && wd.errorCount === 0, `bones=${wd.bones.map((b) => b.bone + ':' + b.centroidDistM).join(',')}`);
  const skin = buildSkinningMatrices(HUMAN, midPose);
  check('63 buildSkinningMatrices: 21 xương', skin.boneCount === 21);
  const skinVal = validateSkinningMatrices(skin);
  check('63 validateSkinningMatrices: det~1, ortho~0, 21 ok', skinVal.okCount === 21 && skinVal.maxOrthoError < 0.01,
    `ok=${skinVal.okCount} bad=${skinVal.badCount} maxOrtho=${skinVal.maxOrthoError}`);
  const bindD = buildBindPoseData(HUMAN);
  const bindVal = validateBindPose(HUMAN, bindD);
  check('63 validateBindPose: ok, hips y > 0', bindVal.ok === true && bindVal.hipsPos[1] > 0.5,
    `hipsY=${bindVal.hipsPos[1]} bones=${bindVal.boneCount}`);
  const poseBent = {};
  for (const b of ['upperLeg_L', 'upperLeg_R']) poseBent[b] = { rotDeg: [45, 0, 0] };
  const skinBent = buildSkinningMatrices(HUMAN, poseBent);
  const def = deformMeshLBS(BOX_MESH, BOX_WEIGHTS_LEGS, skinBent);
  check('63 deformMeshLBS (gối gập 45°): disp > 0, 0 flipped', def.available === true && def.maxDisplacementM > 0.01
    && def.flippedTriangles === 0 && def.triangles === 12,
    `maxDisp=${def.maxDisplacementM} meanDisp=${def.meanDisplacementM} volChange=${def.volumeChangePct}% flipped=${def.flippedTriangles}`);
  const col = detectJointCollapse(BOX_MESH, BOX_WEIGHTS_LEGS, def.deformed, 'hips', HUMAN);
  check('63 detectJointCollapse: ratio đo được, không collapse ở 45°', col.available === true && col.collapseRatio !== null
    && col.collapsed === false, `ratio=${col.collapseRatio} rBefore=${col.radiusBeforeM} rAfter=${col.radiusAfterM}`);
  const knee = testJointDeformation(BOX_MESH, BOX_WEIGHTS_LEGS, HUMAN, 'knee', 60);
  check('63 testJointDeformation knee 60°: disp + collapse đo được', knee.maxDisplacementM > 0 && knee.collapse.upperLeg_L
    && knee.flippedTriangles === 0, `maxDisp=${knee.maxDisplacementM} collapseRatio=${knee.collapse.upperLeg_L.collapseRatio}`);
  const sho = testJointDeformation(BOX_MESH, BOX_WEIGHTS_LEGS, HUMAN, 'shoulder', 45);
  check('63 testJointDeformation shoulder 45°: chạy được', sho.maxDisplacementM >= 0 && sho.triangles === 12);
  const elb = testJointDeformation(BOX_MESH, BOX_WEIGHTS_LEGS, HUMAN, 'elbow', 90);
  check('63 testJointDeformation elbow 90°: chạy được', elb.maxDisplacementM >= 0);
  const r63 = register63(null, {});
  check('63 registerE23Panel(null): mounted=false ở node', r63.mounted === false);
  const sl = solveLinear([[2, 0], [0, 2]], [4, 6]);
  check('63 solveLinear: [2,3]', sl.ok === true && sl.x[0] === 2 && sl.x[1] === 3);
}

// ------------------------------------------------- panel mount (fake DOM) ---
{
  const mkEl = () => {
    const el = { children: [], _html: '', className: '', textContent: '', style: {}, dataset: {}, value: 'three.js',
      set innerHTML(v) { this._html = v; }, get innerHTML() { return this._html; },
      appendChild(c) { this.children.push(c); return c; },
      addEventListener() {},
      querySelector(sel) {
        if (sel.includes('data-f="out"')) return { textContent: '' };
        if (sel.includes('data-f="engine"')) return { value: 'three.js' };
        return null;
      } };
    return el;
  };
  const doc = { createElement: () => mkEl() };
  const root62 = mkEl(); root62.ownerDocument = doc;
  const root63 = mkEl(); root63.ownerDocument = doc;
  const p62 = register62(root62, { profile: HUMAN, clip: walkClip });
  const p63 = register63(root63, { profile: HUMAN, clip: walkClip });
  check('62+63 registerE23Panel (fake DOM): mounted=true, đủ nút', p62.mounted === true && p63.mounted === true
    && p62.actions.length === 6 && p63.actions.length === 8
    && root62.children[0]._html.includes('data-act="thumb"')
    && root63.children[0]._html.includes('data-act="mocap-tl"'),
    `62=${p62.actions.join(',')} 63=${p63.actions.join(',')}`);
}

// ------------------------------------------------------------------ summary ---
console.log('');
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
