// tests/test-59-60-e.mjs — RIGA 2.2 (nhóm E)
// Node, không browser, không three thật. Chạy: node tests/test-59-60-e.mjs
// Kiểm (đo được, không chỉ đếm pass):
//   59 retarget measure: sai số góc retarget ° (sạch ≈ 0, nhiễu +5° bị
//     bắt đúng xương), preview tại frame, foot slide m/bước, jitter °,
//     hybrid IK/FK (sai số đầu chi m trước/sau), đo vùng mặt/ngón trên
//     mapping mẫu (không bịa profile).
//   60 timeline tracks: nội suy target/weight/pole tại frame giữa 2 key
//     (linear + smoothstep), thêm/xóa key, IK/FK switch blend mượt
//     (góc khớp tại frame chuyển không nhảy), transition curve tại frame
//     mẫu, IK/FK curve editor, sai số nội suy vs hàm truth.

import {
  measureRetargetError, retargetPreviewAtFrame, measureFootSlideAfterRetarget,
  measureJitterAfterRetarget, hybridIkFkRetarget, measureEffectorError,
  measureRegionRetargetError, fkBonePositions,
} from '../js/riga2/59-retarget-measure.js';
import {
  createIkTargetTrack, createIkWeightTrack, createPoleTrack,
  createIkFkSwitchTrack, createIkFkTransitionTrack, createTimelineTrack,
  createIkFkCurve, sampleIkFkCurve, setCurvePoint, removeCurvePoint,
  addKey, removeKey, updateKey, sampleTrackAt, sampleTimelineTrack,
  sampleIkFkSwitchAt, transitionCurve, sampleCurveAt, sampleCurveAtFrame,
  measureInterpolationError, validateTrack, blendPosesByWeight,
  measureSwitchJump, keyCount,
} from '../js/riga2/60-timeline-tracks.js';
import { buildBoneMap, retargetClip } from '../js/riga2/19-retarget.js';
import { getProfile as getHumanProfile } from '../js/riga2/03-profiles-human.js';
import { buildWalkClip, buildIdleClip } from '../js/riga2/13-clip-idle-walk-run.js';

let pass = 0; let fail = 0;
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (cond) pass++; else fail++;
}
const approx = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

// ---------------------------------------------------------------- fixtures ---
const human = getHumanProfile();
const walk = buildWalkClip(human);
const idle = buildIdleClip(human);
// Target 1.6 m: nhân bản human, scale mọi pos/lengthM theo 1.6/1.8.
function scaledProfile(profile, heightM) {
  const p = JSON.parse(JSON.stringify(profile));
  const s = heightM / profile.heightM;
  p.heightM = heightM;
  for (const b of p.bones) {
    b.pos = b.pos.map((v) => v * s);
    b.lengthM = b.lengthM * s;
  }
  return p;
}
const shortHuman = scaledProfile(human, 1.6);
const mapHH = buildBoneMap(human, human);
const mapHS = buildBoneMap(human, shortHuman);
const walkRetargeted = retargetClip(walk, human, shortHuman);

// ------------------------------------------------------- 59: measure error ---
{
  // 1. Retarget đồng nhất: sai số ≈ 0 (kỳ vọng = góc nguồn × tỉ lệ 1).
  const e0 = measureRetargetError(walk, retargetClip(walk, human, human), mapHH);
  check('59 retarget đồng nhất sai số ≈ 0°', e0.meanErrDeg < 0.01 && e0.maxErrDeg < 0.01 && e0.mappedCount === Object.keys(walk.tracks).length,
    `mean=${e0.meanErrDeg}° max=${e0.maxErrDeg}° mapped=${e0.mappedCount}`);
  // 2. Retarget 1.8 -> 1.6 m: vẫn ≈ 0° vì retargetClip áp đúng tỉ lệ map.
  const e1 = measureRetargetError(walk, walkRetargeted, mapHS);
  check('59 retarget 1.8->1.6 m sai số ≈ 0°', e1.meanErrDeg < 0.01 && e1.maxErrDeg < 0.01,
    `mean=${e1.meanErrDeg}° max=${e1.maxErrDeg}° scale=${mapHS.scale.toFixed(4)}`);
  // 3. Nhiễu +5° ở lowerArm_L (Walk có track này): đo bắt đúng xương, max ≈ 5°.
  const noisy = JSON.parse(JSON.stringify(walkRetargeted));
  noisy.tracks.lowerArm_L.rotationsDeg = noisy.tracks.lowerArm_L.rotationsDeg.map((r) => [r[0] + 5, r[1], r[2]]);
  const e2 = measureRetargetError(walk, noisy, mapHS);
  check('59 nhiễu +5° bắt đúng xương, max ≈ 5°', e2.worstBone === 'lowerArm_L' && Math.abs(e2.maxErrDeg - 5) < 0.01
    && e2.perBone.lowerArm_L && Math.abs(e2.perBone.lowerArm_L.meanErrDeg - 5) < 0.01,
    `worst=${e2.worstBone} max=${e2.maxErrDeg}° mean lowerArm_L=${e2.perBone.lowerArm_L.meanErrDeg}°`);
  // 4. Xương nguồn không map được: liệt kê unmapped, không crash.
  const e3 = measureRetargetError(walk, walkRetargeted, { map: { hips: 'hips' }, scales: {} });
  check('59 xương không map liệt kê unmapped', e3.unmappedSrc.includes('upperLeg_L') && e3.mappedCount === 1,
    `unmapped=${e3.unmappedSrc.length} xương, mapped=${e3.mappedCount}`);
}

// ------------------------------------------------------- 59: preview frame ---
{
  // 5. Preview frame 10: đủ hàng = số xương map, mean/max khớp measure.
  const pv = retargetPreviewAtFrame(walk, walkRetargeted, mapHS, 10);
  const row = pv.rows.find((r) => r.bone === 'upperLeg_L');
  check('59 preview frame 10 đủ hàng, sai số ≈ 0°', pv.frame === 10 && pv.rows.length === Object.keys(walk.tracks).length
    && pv.meanErrDeg < 0.01 && row && Math.abs(row.errDeg) < 0.01,
    `frame=${pv.frame} t=${pv.time}s rows=${pv.rows.length} mean=${pv.meanErrDeg}°`);
  // 6. Preview theo thời gian {time}: tìm frame gần nhất.
  const pvT = retargetPreviewAtFrame(walk, walkRetargeted, mapHS, { time: 0.5 });
  check('59 preview theo time 0.5s', Math.abs(pvT.time - 0.5) < 0.04 && pvT.rows.length > 0,
    `frame=${pvT.frame} time=${pvT.time}s`);
  // 7. Preview trên clip nhiễu: hàng lowerArm_L err ≈ 5°.
  const noisy = JSON.parse(JSON.stringify(walkRetargeted));
  noisy.tracks.lowerArm_L.rotationsDeg = noisy.tracks.lowerArm_L.rotationsDeg.map((r) => [r[0] + 5, r[1], r[2]]);
  const pvN = retargetPreviewAtFrame(walk, noisy, mapHS, 10);
  const rowN = pvN.rows.find((r) => r.bone === 'lowerArm_L');
  check('59 preview nhiễu: hàng lowerArm_L err ≈ 5°', rowN && Math.abs(rowN.errDeg - 5) < 0.01,
    `err=${rowN ? rowN.errDeg : '?'}°`);
}

// ------------------------------------------------- 59: foot slide + jitter ---
{
  // 8. Foot slide Walk: ~0,20 m/bước — khớp số liệu module 51 (0,21–0,26
  //     m/bước, đi tại chỗ theo thiết kế). Khoảng tiếp xúc có thể tách
  //     thành nhiều đoạn do bob nên không đòi đúng 2 bước.
  const fs = measureFootSlideAfterRetarget(walk, human);
  check('59 foot slide Walk ≈ 0,2 m/bước', fs.slidePerStepM > 0.1 && fs.slidePerStepM < 0.4
    && fs.totalSlideM > 0.5,
    `tổng ${fs.totalSlideM} m / ${fs.steps} khoảng = ${fs.slidePerStepM} m/bước (L ${fs.perFoot.foot_L.slideM} m, R ${fs.perFoot.foot_R.slideM} m)`);
  // 9. Idle trượt ít hơn Walk hẳn.
  const fsIdle = measureFootSlideAfterRetarget(idle, human);
  check('59 foot slide Idle < Walk', fsIdle.totalSlideM < fs.totalSlideM,
    `Idle ${fsIdle.totalSlideM} m < Walk ${fs.totalSlideM} m`);
  // 10. Jitter Walk mượt: mean vài độ/frame; clip nhiễu ±2° luân phiên tăng jitter.
  const j0 = measureJitterAfterRetarget(walk);
  const jittery = JSON.parse(JSON.stringify(walk));
  for (const tr of Object.values(jittery.tracks)) {
    tr.rotationsDeg = tr.rotationsDeg.map((r, i) => [r[0] + (i % 2 === 0 ? 2 : -2), r[1], r[2]]);
  }
  const j1 = measureJitterAfterRetarget(jittery);
  check('59 jitter Walk mượt, nhiễu ±2° tăng jitter', j0.meanStepDeg > 0 && j0.meanStepDeg < 10
    && j1.meanStepDeg > j0.meanStepDeg + 2,
    `sạch mean=${j0.meanStepDeg}° max=${j0.maxStepDeg}° -> nhiễu mean=${j1.meanStepDeg}°`);
}

// ------------------------------------------------------- 59: hybrid IK/FK ---
// Clip tay tổng hợp (plainClip tự tạo): Walk/Attack không có track
// upperArm nên chain tay cần clip riêng có đủ shoulder/upperArm/lowerArm/hand.
function makeArmClip() {
  const n = 31, times = Array.from({ length: n }, (_, i) => i / 30);
  const mk = (fn) => ({ times: [...times], rotationsDeg: times.map((t) => fn(t)) });
  return { name: 'ArmSwing', duration: 1, fps: 30, procedural: true,
    tracks: {
      hips: { times: [...times], rotationsDeg: times.map(() => [0, 0, 0]),
        positions: times.map(() => [0, 0.92, 0]) },
      chest: mk(() => [0, 0, 0]),
      shoulder_L: mk(() => [0, 0, 0]),
      upperArm_L: mk((t) => [0, -20 * Math.sin(2 * Math.PI * t), 0]),
      lowerArm_L: mk((t) => [0, 0, 20 + 10 * Math.sin(2 * Math.PI * t)]),
      hand_L: mk(() => [0, 0, 0]),
    } };
}
{
  // 11. Nhiễu +12° ở upperLeg_L (chain chân Walk có đủ track):
  //     IK correction kéo bàn chân về target, sai số giảm mạnh.
  const target = JSON.parse(JSON.stringify(walkRetargeted));
  const perturbed = JSON.parse(JSON.stringify(walkRetargeted));
  perturbed.tracks.upperLeg_L.rotationsDeg = perturbed.tracks.upperLeg_L.rotationsDeg.map((r) => [r[0] + 12, r[1], r[2]]);
  // Target = FK của clip đích CHƯA nhiễu (chính là pose đúng cần về).
  const before = measureEffectorError(perturbed, target, shortHuman, shortHuman, { targetScale: 1 });
  const hyb = hybridIkFkRetarget(target, perturbed, shortHuman, shortHuman, { targetScale: 1 });
  check('59 hybrid IK: chân nhiễu +12° về lại target', before.perChain.leg_L.meanErrM > 0.05
    && hyb.after.perChain.leg_L.meanErrM < 0.005
    && hyb.after.perChain.leg_L.meanErrM < before.perChain.leg_L.meanErrM,
    `leg_L trước ${before.perChain.leg_L.meanErrM} m -> sau ${hyb.after.perChain.leg_L.meanErrM} m`);
  // 11b. Chain tay trên clip tay tổng hợp: nhiễu +12° ở upperArm_L theo
  //      trục RY (trục vung tay — rx là roll quanh trục tay, tay hầu như
  //      không dịch chuyển nên không dùng để test).
  const armClip = makeArmClip();
  const armPerturbed = JSON.parse(JSON.stringify(armClip));
  armPerturbed.tracks.upperArm_L.rotationsDeg = armPerturbed.tracks.upperArm_L.rotationsDeg.map((r) => [r[0], r[1] + 12, r[2]]);
  const beforeArm = measureEffectorError(armPerturbed, armClip, human, human, { targetScale: 1 });
  const hybArm = hybridIkFkRetarget(armClip, armPerturbed, human, human, { targetScale: 1 });
  check('59 hybrid IK: tay nhiễu +12° về lại target', beforeArm.perChain.arm_L.meanErrM > 0.05
    && hybArm.after.perChain.arm_L.meanErrM < 0.005,
    `arm_L trước ${beforeArm.perChain.arm_L.meanErrM} m -> sau ${hybArm.after.perChain.arm_L.meanErrM} m`);
  // 12. Retarget thật 1.8 -> 1.6 m: hybrid không làm tệ hơn (sau <= trước).
  //     Walk không có track upperArm nên chain tay bị skip — báo rõ trong kết quả.
  const hyb2 = hybridIkFkRetarget(walk, walkRetargeted, human, shortHuman);
  const skippedArm = hyb2.chains.filter((c) => c.skipped).map((c) => c.id);
  check('59 hybrid IK retarget thật: sau <= trước', hyb2.after.meanErrM <= hyb2.before.meanErrM + 1e-9
    && hyb2.chains.every((c) => c.skipped || (hyb2.after.perChain[c.id]?.meanErrM ?? 0) <= (hyb2.before.perChain[c.id]?.meanErrM ?? 0) + 1e-9),
    `trước ${hyb2.before.meanErrM} m -> sau ${hyb2.after.meanErrM} m (cải thiện ${hyb2.improvementPct}%), chain skip: ${skippedArm.join(', ') || 'không'}`);
  // 13. Không mutate clip gốc; clip hybrid giữ procedural + tên hậu tố.
  const copyBefore = JSON.stringify(perturbed);
  const hyb3 = hybridIkFkRetarget(target, perturbed, shortHuman, shortHuman, { targetScale: 1 });
  check('59 hybrid không mutate gốc, giữ procedural', JSON.stringify(perturbed) === copyBefore
    && hyb3.clip.procedural === true && hyb3.clip.name.endsWith('_hybrid'),
    `tên=${hyb3.clip.name}, correctedFrames=${hyb3.correctedFrames}, clamped=${hyb3.clampedFrames}`);
  // 14. ikWeight = 0: không đổi gì (sau == trước).
  const hyb0 = hybridIkFkRetarget(target, perturbed, shortHuman, shortHuman, { targetScale: 1, ikWeight: 0 });
  check('59 hybrid ikWeight=0 không đổi clip', Math.abs(hyb0.after.meanErrM - hyb0.before.meanErrM) < 1e-9,
    `trước ${hyb0.before.meanErrM} m, sau ${hyb0.after.meanErrM} m`);
}

// ------------------------------------------- 59: facial/finger (chỉ đo) ---
{
  // 15. Clip mặt/ngón mẫu (plainClip tự tạo, mapping Nhóm D giả định):
  //     đo được sai số khi nhiễu +3° ở jaw.
  const faceSrc = { name: 'FaceTest', duration: 1, fps: 30, procedural: true,
    tracks: {
      jaw: { times: [0, 0.5, 1], rotationsDeg: [[0, 0, 0], [10, 0, 0], [0, 0, 0]] },
      brow_L: { times: [0, 0.5, 1], rotationsDeg: [[0, 0, 0], [5, 0, 0], [0, 0, 0]] },
    } };
  const faceDst = JSON.parse(JSON.stringify(faceSrc));
  faceDst.tracks.jaw.rotationsDeg = faceDst.tracks.jaw.rotationsDeg.map((r) => [r[0] + 3, r[1], r[2]]);
  const faceMap = { map: { jaw: 'jaw', brow_L: 'brow_L' }, scales: { jaw: 1, brow_L: 1 } };
  const fr = measureRegionRetargetError(faceSrc, faceDst, faceMap, ['jaw', 'brow_L'], 'facial');
  check('59 đo facial: nhiễu jaw +3° bắt được', fr.available === true && fr.worstBone === 'jaw'
    && Math.abs(fr.maxErrDeg - 3) < 0.01,
    `region=${fr.region} max=${fr.maxErrDeg}° worst=${fr.worstBone}`);
  // 16. Clip không có xương vùng: trả available:false trung thực.
  const fr2 = measureRegionRetargetError(walk, walkRetargeted, mapHS, ['jaw', 'brow_L'], 'facial');
  check('59 facial không có xương vùng -> available:false', fr2.available === false && /không có xương/.test(fr2.reason),
    fr2.reason.slice(0, 60));
  // 17. Finger: mapping chưa map xương nào -> available:false.
  const fin = { name: 'FingerTest', duration: 1, fps: 30, procedural: true,
    tracks: { index_1_L: { times: [0, 1], rotationsDeg: [[0, 0, 0], [20, 0, 0]] } } };
  const fin2 = measureRegionRetargetError(fin, fin, { map: {} }, ['index_1_L'], 'finger');
  check('59 finger chưa có mapping -> available:false', fin2.available === false && /chưa map/.test(fin2.reason),
    fin2.reason.slice(0, 60));
}

// ------------------------------------------------- 60: IK target/weight/pole ---
{
  // 18. IK target track: linear giữa 2 key, frame 5 = đúng giữa.
  const t = createIkTargetTrack({ name: 'hand_L target', bone: 'hand_L', fps: 30,
    keys: [{ frame: 0, value: [0, 1, 0] }, { frame: 10, value: [0, 1, 1] }] });
  const mid = sampleTrackAt(t, 5);
  check('60 IK target linear frame 5 = giữa', approx(mid[0], 0) && approx(mid[1], 1) && approx(mid[2], 0.5),
    `pos=[${mid.map((v) => v.toFixed(3)).join(', ')}] (kỳ vọng [0, 1, 0.5])`);
  // 19. Smoothstep: frame 2.5 (u=0.25) -> s=0.15625.
  const ts = createIkTargetTrack({ fps: 30,
    keys: [{ frame: 0, value: [0, 0, 0], interpolation: 'smoothstep' }, { frame: 10, value: [0, 0, 1] }] });
  const s25 = sampleTrackAt(ts, 2.5);
  check('60 IK target smoothstep u=0.25 -> 0.15625', Math.abs(s25[2] - 0.15625) < 1e-6,
    `z=${s25[2].toFixed(5)} (kỳ vọng 0.15625)`);
  // 20. IK weight track: 0 -> 1, frame 5 = 0.5; ngoài biên clamp.
  const w = createIkWeightTrack({ chainId: 'arm_L', fps: 30,
    keys: [{ frame: 0, value: 0 }, { frame: 10, value: 1 }] });
  check('60 IK weight frame 5 = 0.5, clamp biên', approx(sampleTrackAt(w, 5), 0.5)
    && approx(sampleTrackAt(w, -1), 0) && approx(sampleTrackAt(w, 20), 1),
    `f5=${sampleTrackAt(w, 5)}, f-1=${sampleTrackAt(w, -1)}, f20=${sampleTrackAt(w, 20)}`);
  // 21. Pole track: nội suy vec3 đúng.
  const p = createPoleTrack({ chainId: 'arm_L', fps: 30,
    keys: [{ frame: 0, value: [-0.6, 1.1, -0.4] }, { frame: 20, value: [-0.6, 1.1, 0.4] }] });
  const pm = sampleTrackAt(p, 10);
  check('60 pole frame 10 = giữa', approx(pm[2], 0), `pole=[${pm.map((v) => v.toFixed(2)).join(', ')}]`);
  // 22. addKey/removeKey/updateKey: không mutate gốc, nội suy đổi theo key mới.
  const t2 = addKey(t, { frame: 5, value: [0, 1, 0.9] });
  const removed = removeKey(t2, 5);
  const upd = updateKey(t, 10, { value: [0, 1, 2] });
  check('60 add/remove/update key', keyCount(t) === 2 && keyCount(t2) === 3
    && approx(sampleTrackAt(t2, 5)[2], 0.9) && removed.removed === true
    && keyCount(removed.track) === 2 && approx(sampleTrackAt(upd, 10)[2], 2),
    `gốc ${keyCount(t)} key, thêm -> ${keyCount(t2)}, xoá -> ${keyCount(removed.track)}, sửa f10 z=${sampleTrackAt(upd, 10)[2]}`);
  // 23. validateTrack bắt weight ngoài [0,1] (qua addKey).
  let valErr = null;
  try { addKey(w, { frame: 5, value: 1.5 }); } catch (e) { valErr = e; }
  const bad = { ...w, keys: [{ frame: 0, value: 0 }, { frame: 5, value: 2 }] };
  check('60 validate weight ngoài [0,1]', !!valErr && validateTrack(bad).ok === false,
    valErr ? valErr.message : 'không throw');
}

// --------------------------------------------------- 60: IK/FK switch ---
{
  // 24. Switch fk (f0) -> ik (f30), blend 6 frame, smoothstep:
  //     f20 fk w=0; f30 bắt đầu blend w=0; f33 w=0.5; f36 ik w=1.
  const sw = createIkFkSwitchTrack({ chainId: 'arm_L', fps: 30, blendFrames: 6,
    keys: [{ frame: 0, value: 'fk' }, { frame: 30, value: 'ik' }] });
  const s20 = sampleIkFkSwitchAt(sw, 20);
  const s30 = sampleIkFkSwitchAt(sw, 30);
  const s33 = sampleIkFkSwitchAt(sw, 33);
  const s36 = sampleIkFkSwitchAt(sw, 36);
  check('60 IK/FK switch blend mượt 6 frame', s20.mode === 'fk' && s20.ikWeight === 0
    && s30.blending === true && s30.ikWeight === 0
    && Math.abs(s33.ikWeight - 0.5) < 1e-4 && s36.mode === 'ik' && s36.ikWeight === 1,
    `f20 w=${s20.ikWeight}, f30 w=${s30.ikWeight} blending=${s30.blending}, f33 w=${s33.ikWeight}, f36 w=${s36.ikWeight}`);
  // 25. Đo nhảy góc tại frame chuyển: pose FK -> IK lệch 30° ở 1 xương,
  //     blend 6 frame -> bước lớn nhất < 10°/frame.
  const poseFK = { upperArm_L: [0, 0, 0], lowerArm_L: [0, 0, 0] };
  const poseIK = { upperArm_L: [30, 0, 0], lowerArm_L: [0, 0, 0] };
  const jump = measureSwitchJump(poseFK, poseIK, sw);
  check('60 góc khớp tại frame chuyển không nhảy > 10°', jump.maxStepDeg < 10 && jump.maxStepDeg > 0,
    `maxStep=${jump.maxStepDeg}° meanStep=${jump.meanStepDeg}°`);
  // 26. Blend 0 frame: chuyển tức thì -> bước = 30° (đo thật, báo rõ).
  const swHard = createIkFkSwitchTrack({ chainId: 'arm_L', blendFrames: 0,
    keys: [{ frame: 0, value: 'fk' }, { frame: 30, value: 'ik' }] });
  const jumpHard = measureSwitchJump(poseFK, poseIK, swHard);
  check('60 blend 0 frame: nhảy đúng 30° (đo thật)', Math.abs(jumpHard.maxStepDeg - 30) < 1e-6,
    `maxStep=${jumpHard.maxStepDeg}°`);
  // 27. Transition track (344): giống switch + curve riêng.
  const tr = createIkFkTransitionTrack({ chainId: 'leg_L', blendFrames: 10,
    curve: transitionCurve({ type: 'ease-in-out' }),
    keys: [{ frame: 0, value: 'fk' }, { frame: 20, value: 'ik' }] });
  const trMid = sampleIkFkSwitchAt(tr, 25);
  check('60 transition track ease-in-out f25 w=0.5', Math.abs(trMid.ikWeight - 0.5) < 1e-4 && trMid.blending === true,
    `f25 w=${trMid.ikWeight} blending=${trMid.blending}`);
}

// ------------------------------------------- 60: transition curve + editor ---
{
  // 28. Curve preset tại frame mẫu: ease-in t=0.5 -> 0.25; ease-out -> 0.75.
  const ei = transitionCurve({ type: 'ease-in' });
  const eo = transitionCurve({ type: 'ease-out' });
  const eio = transitionCurve({ type: 'ease-in-out' });
  const ss = transitionCurve({ type: 'smoothstep' });
  check('60 curve preset tại t=0.5', Math.abs(sampleCurveAt(ei, 0.5) - 0.25) < 1e-9
    && Math.abs(sampleCurveAt(eo, 0.5) - 0.75) < 1e-9
    && Math.abs(sampleCurveAt(eio, 0.5) - 0.5) < 1e-9
    && Math.abs(sampleCurveAt(ss, 0.25) - 0.15625) < 1e-9,
    `ease-in=${sampleCurveAt(ei, 0.5)}, ease-out=${sampleCurveAt(eo, 0.5)}, ease-in-out=${sampleCurveAt(eio, 0.5)}, smoothstep(0.25)=${sampleCurveAt(ss, 0.25)}`);
  // 29. Custom curve: điểm (0,0)-(0.5,0.8)-(1,1), t=0.25 -> 0.4.
  const custom = transitionCurve({ type: 'custom',
    points: [{ t: 0, v: 0 }, { t: 0.5, v: 0.8 }, { t: 1, v: 1 }] });
  check('60 custom curve t=0.25 -> 0.4', Math.abs(sampleCurveAt(custom, 0.25) - 0.4) < 1e-9
    && Math.abs(sampleCurveAtFrame(custom, 15, 10, 20) - 0.8) < 1e-9,
    `t=0.25 -> ${sampleCurveAt(custom, 0.25)}, frame 15/10-20 -> ${sampleCurveAtFrame(custom, 15, 10, 20)}`);
  // 30. IK/FK curve editor: smoothstep frame giữa = 0.5; set điểm chuyển
  //     preset -> custom (9 mẫu) rồi sửa điểm.
  const ed = createIkFkCurve('arm_L', transitionCurve({ type: 'smoothstep' }), { startFrame: 0, endFrame: 30 });
  const mid = sampleIkFkCurve(ed, 15);
  const edited = setCurvePoint(ed, 0.5, 0.9);
  const midEd = sampleIkFkCurve(edited.editor, 15);
  check('60 IK/FK curve editor giữa=0.5, sửa điểm -> 0.9', Math.abs(mid - 0.5) < 1e-9
    && edited.converted === true && Math.abs(midEd - 0.9) < 1e-9,
    `giữa=${mid}, sau sửa=${midEd}, converted=${edited.converted}`);
  // 31. removeCurvePoint: xoá được điểm custom; giữ tối thiểu 2 điểm.
  const ed2 = createIkFkCurve('arm_L', custom, { startFrame: 0, endFrame: 30 });
  const rm = removeCurvePoint(ed2, 0.5);
  const rm2 = removeCurvePoint(rm.editor, 0);
  check('60 removeCurvePoint', rm.removed === true && rm2.removed === false,
    `xoá t=0.5: ${rm.removed}, xoá tiếp (còn 2 điểm): ${rm2.removed}`);
}

// --------------------------------------- 60: sai số nội suy + track chung ---
{
  // 32. Sai số nội suy vs truth tuyến tính: track linear -> maxErr ≈ 0.
  const w = createIkWeightTrack({ fps: 30,
    keys: [{ frame: 0, value: 0 }, { frame: 10, value: 1 }] });
  const errLin = measureInterpolationError(w, (f) => f / 10, [2.5, 5, 7.5]);
  check('60 nội suy linear khớp truth tuyến tính', errLin.maxErr < 1e-9,
    `maxErr=${errLin.maxErr}`);
  // 33. Track smoothstep vs truth tuyến tính: sai số thật > 0.05 ở giữa.
  const ws = createIkWeightTrack({ fps: 30,
    keys: [{ frame: 0, value: 0, interpolation: 'smoothstep' }, { frame: 10, value: 1 }] });
  const errSs = measureInterpolationError(ws, (f) => f / 10, [2.5, 5, 7.5]);
  check('60 smoothstep lệch truth tuyến tính > 0.05', errSs.maxErr > 0.05,
    `maxErr=${errSs.maxErr} tại frame ${errSs.worstFrame}`);
  // 34. Track chung: facial (1240/1300 — chỉ track/curve chung, Nhóm D
  //     làm nội dung biểu cảm) + scale (1293) + controller (1156).
  const facial = createTimelineTrack('facial', { bone: 'jaw', fps: 30,
    keys: [{ frame: 0, value: 0 }, { frame: 10, value: 0.8 }] });
  const scale = createTimelineTrack('scale', { bone: 'hips', fps: 30,
    keys: [{ frame: 0, value: 1 }, { frame: 10, value: 1.5 }] });
  const ctrl = createTimelineTrack('controller', { name: 'speed', fps: 30,
    keys: [{ frame: 0, value: 0 }, { frame: 10, value: 2 }] });
  check('60 track chung facial/scale/controller nội suy đúng',
    approx(sampleTimelineTrack(facial, 5), 0.4)
    && approx(sampleTimelineTrack(scale, 5), 1.25)
    && approx(sampleTimelineTrack(ctrl, 5), 1),
    `facial f5=${sampleTimelineTrack(facial, 5)}, scale f5=${sampleTimelineTrack(scale, 5)}, ctrl f5=${sampleTimelineTrack(ctrl, 5)}`);
  // 35. blendPosesByWeight: w=0.5 -> giữa 2 pose.
  const bp = blendPosesByWeight({ upperArm_L: [0, 0, 0] }, { upperArm_L: [20, 0, 0] }, 0.5);
  check('60 blendPosesByWeight w=0.5', approx(bp.upperArm_L[0], 10), `rx=${bp.upperArm_L[0]}°`);
  // 36. fkBonePositions dùng được từ module 59 (phục vụ đo ngoài).
  const pos = fkBonePositions(human, walk, 'foot_L');
  check('60 fkBonePositions foot_L đủ frame, y gần đất', pos.length === walk.tracks.foot_L.times.length
    && pos.every((p) => p !== null) && Math.min(...pos.map((p) => p[1])) < 0.1,
    `frames=${pos.length}, minY=${Math.min(...pos.map((p) => p[1])).toFixed(3)} m`);
}

// ------------------------------------------------------------------ summary ---
console.log('');
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
