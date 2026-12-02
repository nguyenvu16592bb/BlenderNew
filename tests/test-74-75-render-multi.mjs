// tests/test-74-75-render-multi.mjs — RIGA 2.4 nhóm G (1924 / 1974)
// Node, không browser, không three, không WebGL.
//   1924: CPU path tracer thật — đo pixel (khác nền, nhiều màu, bóng đổ),
//     progressive (1spp -> 8spp đổi ảnh), determinism (cùng seed = cùng ảnh),
//     PPM đúng định dạng, perf mesh ~1500 tri.
//   1974: layout đa màn hình — đo thuần (features/điểm đặt cửa sổ, chọn
//     màn hình, serialize/restore layout); hàm trình duyệt ở node trả
//     available:false trung thực (kiểm thật ở probe desktop browser).
// Chạy: node tests/test-74-75-render-multi.mjs — exit 1 khi có FAIL.
import assert from 'node:assert/strict';

import {
  mulberry32, sceneFromMesh, groundPlane, boxTriangles, uvSphereTriangles,
  sceneFromJoints, defaultLights, buildBvh, createCamera, createPathTracer,
  toneMapACES, measureImage, regionLuminance, renderPreviewStatus,
} from '../js/riga2/74-render-preview.js';
import {
  computePopoutFeatures, pickScreen, isMultiMonitorCapable,
  serializeLayout, validateLayout, restoreLayout,
  getScreenDetailsSafe, openPopoutPanel, openPanelOnScreen, multiMonitorStatus,
} from '../js/riga2/75-multi-monitor.js';

let pass = 0, fail = 0, skipped = 0;
const failures = [];
function check(name, fn) {
  try {
    const r = fn();
    if (r && typeof r.then === 'function') {
      return r.then(() => { pass += 1; console.log(`PASS ${name}`); })
        .catch((e) => { fail += 1; failures.push(name); console.log(`FAIL ${name} — ${e.message}`); });
    }
    pass += 1; console.log(`PASS ${name}`);
  } catch (e) { fail += 1; failures.push(name); console.log(`FAIL ${name} — ${e.message}`); }
  return Promise.resolve();
}
function skip(name, reason) { skipped += 1; console.log(`SKIP ${name} — ${reason}`); }

function meanAbsDiff(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return s / a.length;
}
function testScene() {
  return {
    triangles: [
      ...boxTriangles({ center: [0, 0.5, 0], size: [1, 1, 1], color: [0.8, 0.3, 0.25] }),
      ...uvSphereTriangles({ center: [-0.9, 0.4, -0.4], radius: 0.4, widthSeg: 12, heightSeg: 8, color: [0.3, 0.6, 0.9] }),
      ...groundPlane({ size: 10, y: 0, color: [0.45, 0.45, 0.5] }),
    ],
    spheres: [],
    lights: defaultLights(),
    background: [0.05, 0.06, 0.08],
  };
}
const camera = createCamera({ position: [0, 1.6, 4.5], lookAt: [0, 0.6, 0], fovDeg: 45, aspect: 64 / 48 });

// --- 1924 -------------------------------------------------------------------
await check('1924 sceneFromMesh: box 12 tri, màu giữ nguyên', () => {
  const pos = new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0]);
  const scene = sceneFromMesh({ positions: pos, index: [0, 1, 2, 3, 4, 5], color: [0.1, 0.2, 0.3] });
  assert.equal(scene.triangles.length, 2);
  assert.deepEqual(scene.triangles[0].color, [0.1, 0.2, 0.3]);
  assert.throws(() => sceneFromMesh({ positions: new Float32Array([1, 2]) }), /positions/);
});

await check('1924 buildBvh: 200 tri -> nhiều node, đếm đúng', () => {
  const tris = uvSphereTriangles({ widthSeg: 16, heightSeg: 12 });
  assert.ok(tris.length > 150, `sphere 16x12 phải >150 tri, nhận ${tris.length}`);
  const bvh = buildBvh(tris);
  assert.equal(bvh.triangleCount, tris.length);
  assert.ok(bvh.nodeCount > 1, `BVH phải chia node, nhận ${bvh.nodeCount}`);
  console.log(`    -> ${tris.length} tri, ${bvh.nodeCount} BVH nodes`);
});

await check('1924 path tracer 1spp: ảnh có vật thể, nhiều màu, sáng hữu hạn', () => {
  const t = createPathTracer(testScene(), camera, { width: 64, height: 48, maxBounces: 2 });
  const r = t.renderSamples(1);
  assert.equal(r.samples, 1);
  assert.ok(r.elapsedMs >= 0);
  const st = t.stats();
  assert.ok(st.meanLuminance > 5 && st.meanLuminance < 250, `meanLum=${st.meanLuminance}`);
  assert.ok(st.distinctColors > 10, `chỉ ${st.distinctColors} màu — ảnh gần như phẳng`);
  const m = measureImage(t.getPixels(), 64, 48, { background: [13, 15, 20] });
  assert.ok(m.nonBackgroundPixels > 200, `chỉ ${m.nonBackgroundPixels} pixel khác nền`);
  assert.ok(t.getPixels().every((v) => Number.isFinite(v) && v >= 0 && v <= 255));
  console.log(`    -> 64x48 1spp: meanLum=${st.meanLuminance} distinct=${st.distinctColors} nonBg=${m.nonBackgroundPixels}`);
});

await check('1924 determinism: cùng seed -> cùng pixel', () => {
  const a = createPathTracer(testScene(), camera, { width: 32, height: 24, seed: 777 });
  const b = createPathTracer(testScene(), camera, { width: 32, height: 24, seed: 777 });
  a.renderSamples(2); b.renderSamples(2);
  assert.deepEqual([...a.getPixels()], [...b.getPixels()]);
  const c = createPathTracer(testScene(), camera, { width: 32, height: 24, seed: 778 });
  c.renderSamples(2);
  assert.ok(meanAbsDiff(a.getPixels(), c.getPixels()) > 0.01, 'seed khác phải cho ảnh khác');
});

await check('1924 progressive: 1spp -> 8spp ảnh thay đổi (hội tụ)', () => {
  const t = createPathTracer(testScene(), camera, { width: 64, height: 48, maxBounces: 2 });
  t.renderSamples(1);
  const snap1 = t.getPixels();
  t.renderSamples(7);
  assert.equal(t.samples(), 8);
  const d = meanAbsDiff(snap1, t.getPixels());
  assert.ok(d > 0.05, `ảnh 1spp vs 8spp gần như giống hệt (diff=${d.toFixed(3)}) — progressive không cộng dồn?`);
  assert.ok(d < 60, `ảnh đổi quá nhiều (diff=${d.toFixed(1)}) — có thể RNG không ổn định`);
  console.log(`    -> meanAbsDiff 1spp->8spp = ${d.toFixed(2)} (0..255), ${t.stats().elapsedMs}ms cho 8spp`);
});

await check('1924 bóng đổ: có sphere -> vùng đất dưới sphere tối hơn khi không có sphere', () => {
  const withSphere = { triangles: [
    ...uvSphereTriangles({ center: [0, 0.5, 0], radius: 0.5, widthSeg: 16, heightSeg: 12, color: [0.8, 0.3, 0.25] }),
    ...groundPlane({ size: 10, y: 0 }),
  ], spheres: [], lights: defaultLights(), background: [0.05, 0.06, 0.08] };
  const withoutSphere = { ...withSphere, triangles: [...groundPlane({ size: 10, y: 0 })] };
  const cam = createCamera({ position: [0, 2.2, 4], lookAt: [0, 0.2, 0], fovDeg: 45, aspect: 64 / 48 });
  const a = createPathTracer(withSphere, cam, { width: 64, height: 48, maxBounces: 1 });
  const b = createPathTracer(withoutSphere, cam, { width: 64, height: 48, maxBounces: 1 });
  a.renderSamples(4); b.renderSamples(4);
  // So sánh toàn ảnh: đếm pixel tối hơn hẳn khi có sphere (bóng đổ + sphere
  // che đất). Không ghim tọa độ vùng bóng — vị trí bóng phụ thuộc đèn/camera.
  const pa = a.getPixels(), pb = b.getPixels();
  let darkCount = 0, sx = 0, sy = 0;
  for (let y = 0; y < 48; y++) {
    for (let x = 0; x < 64; x++) {
      const i = (y * 64 + x) * 3;
      const la = 0.2126 * pa[i] + 0.7152 * pa[i + 1] + 0.0722 * pa[i + 2];
      const lb = 0.2126 * pb[i] + 0.7152 * pb[i + 1] + 0.0722 * pb[i + 2];
      if (lb - la > 10) { darkCount += 1; sx += x; sy += y; }
    }
  }
  assert.ok(darkCount > 100, `phải có >100 pixel tối hơn do bóng/che khuất, nhận ${darkCount}`);
  const cx = sx / darkCount, cy = sy / darkCount;
  assert.ok(cx > 16 && cx < 48 && cy > 8 && cy < 40, `tâm vùng tối phải quanh giữa ảnh, nhận (${cx.toFixed(1)}, ${cy.toFixed(1)})`);
  console.log(`    -> pixel tối hơn: ${darkCount}, tâm vùng tối (${cx.toFixed(1)}, ${cy.toFixed(1)})`);
});

await check('1924 toPPM: đúng header P6 + đủ byte; toDataURL ở node -> available:false', () => {
  const t = createPathTracer(testScene(), camera, { width: 16, height: 12 });
  assert.throws(() => t.toPPM(), /chưa render/);
  t.renderSamples(1);
  const ppm = t.toPPM();
  const header = Buffer.from('P6\n16 12\n255\n', 'ascii');
  assert.ok(ppm.subarray(0, header.length).equals(header), 'header PPM sai');
  assert.equal(ppm.length, header.length + 16 * 12 * 3);
  const url = t.toDataURL();
  assert.equal(url.available, false);
  assert.match(url.reason, /trình duyệt/);
});

await check('1924 sceneFromJoints: 5 khớp -> 5 sphere + render được', () => {
  const joints = { hips: [0, 1, 0], head: [0, 1.6, 0], shoulder_L: [-0.3, 1.45, 0], shoulder_R: [0.3, 1.45, 0], knee_L: [-0.15, 0.5, 0] };
  const scene = sceneFromJoints(joints, { radius: 0.08 });
  assert.equal(scene.spheres.length, 5);
  assert.ok(scene.triangles.length === 2, 'chỉ có mặt đất (2 tri)');
  const t = createPathTracer(scene, createCamera({ position: [0, 1.4, 3.5], lookAt: [0, 1, 0], aspect: 48 / 36 }), { width: 48, height: 36 });
  t.renderSamples(2);
  const m = measureImage(t.getPixels(), 48, 36, { background: [13, 15, 20] });
  assert.ok(m.nonBackgroundPixels > 50, `khớp preview phải thấy được, nonBg=${m.nonBackgroundPixels}`);
  assert.ok(m.distinctColors > 5);
});

await check('1924 perf: mesh ~1500 tri, 128x96, 2spp hoàn thành < 30s', () => {
  const tris = uvSphereTriangles({ widthSeg: 32, heightSeg: 24 });
  assert.ok(tris.length > 1400, `cần >1400 tri, nhận ${tris.length}`);
  const scene = { triangles: [...tris, ...groundPlane({ size: 10, y: 0 })], spheres: [], lights: defaultLights(), background: [0.05, 0.06, 0.08] };
  const t0 = Date.now();
  const t = createPathTracer(scene, camera, { width: 128, height: 96, maxBounces: 2 });
  t.renderSamples(2);
  const ms = Date.now() - t0;
  assert.ok(ms < 30000, `render quá chậm: ${ms}ms`);
  assert.ok(t.stats().meanLuminance > 5);
  console.log(`    -> ${tris.length} tri, 128x96, 2spp: ${ms}ms (${t.stats().msPerSample}ms/sample)`);
});

await check('1924 toneMapACES: 0->0, sáng mạnh->255, đơn điệu', () => {
  assert.deepEqual(toneMapACES([0, 0, 0]), [0, 0, 0]);
  assert.deepEqual(toneMapACES([10, 10, 10]), [255, 255, 255]);
  const a = toneMapACES([0.2, 0.2, 0.2])[0];
  const b = toneMapACES([0.8, 0.8, 0.8])[0];
  assert.ok(a > 0 && a < b && b <= 255, `tone map phải đơn điệu tăng: ${a} < ${b}`);
});

await check('1924 renderPreviewStatus: ghi rõ offline, không phải realtime', () => {
  const s = renderPreviewStatus();
  assert.match(s.engine, /CPU path tracer/);
  assert.equal(s.browser, false);
  assert.match(s.notRealtime, /offline/);
});

// --- 1974 -------------------------------------------------------------------
const SCREEN2 = { label: 'HDMI-2', isPrimary: false, isInternal: false, availLeft: 1920, availTop: 0, availWidth: 1920, availHeight: 1080, width: 1920, height: 1080 };
const SCREEN1 = { label: 'Built-in', isPrimary: true, isInternal: true, availLeft: 0, availTop: 0, availWidth: 1920, availHeight: 1080, width: 1920, height: 1080 };

await check('1974 computePopoutFeatures: căn giữa trên màn hình 2 (left=2430, top=215)', () => {
  const f = computePopoutFeatures(SCREEN2, { width: 900, height: 650 });
  assert.equal(f.left, 2430);
  assert.equal(f.top, 215);
  assert.equal(f.width, 900);
  assert.equal(f.height, 650);
  assert.match(f.features, /left=2430,top=215,width=900,height=650/);
  const big = computePopoutFeatures(SCREEN1, { width: 4000, height: 2000 });
  assert.equal(big.width, 1920, 'width phải kẹp theo availWidth');
  assert.equal(big.left, 0);
  assert.throws(() => computePopoutFeatures({ availWidth: 0, availHeight: 0 }), /kích thước/);
});

await check('1974 pickScreen: theo label / index / primary / lỗi rõ ràng', () => {
  const byLabel = pickScreen([SCREEN1, SCREEN2], { label: 'HDMI-2' });
  assert.equal(byLabel.available, true);
  assert.equal(byLabel.screen.label, 'HDMI-2');
  assert.equal(byLabel.index, 1);
  const byIndex = pickScreen([SCREEN1, SCREEN2], { screenIndex: 0 });
  assert.equal(byIndex.screen.label, 'Built-in');
  const primary = pickScreen([SCREEN2, SCREEN1], {});
  assert.equal(primary.screen.label, 'Built-in', 'preferPrimary phải chọn màn hình chính');
  assert.equal(pickScreen([], {}).available, false);
  assert.equal(pickScreen([SCREEN1], { screenIndex: 5 }).available, false);
  assert.equal(pickScreen([SCREEN1], { label: 'Không có' }).available, false);
});

await check('1974 isMultiMonitorCapable: 2 màn + API -> capable; mobile/API thiếu -> không', () => {
  const ok = isMultiMonitorCapable({ hasGetScreenDetails: true, screenCount: 2, hasWindowOpen: true });
  assert.equal(ok.capable, true);
  assert.equal(ok.screens, 2);
  const one = isMultiMonitorCapable({ hasGetScreenDetails: true, screenCount: 1, hasWindowOpen: true });
  assert.equal(one.capable, false);
  const noApi = isMultiMonitorCapable({ hasGetScreenDetails: false, hasWindowOpen: true });
  assert.equal(noApi.capable, false);
  assert.match(noApi.reason, /window\.getScreenDetails/);
  const mob = isMultiMonitorCapable({ hasGetScreenDetails: false, hasWindowOpen: true, isMobile: true });
  assert.equal(mob.capable, false);
  assert.match(mob.reason, /Điện thoại/);
});

await check('1974 serializeLayout + validateLayout: 2 cửa sổ 2 màn -> multiMonitor=true', () => {
  const layout = serializeLayout([
    { panelId: 'timeline', url: 'Rigapro.html?panel=timeline', screenLabel: 'Built-in', left: 100, top: 50, width: 900, height: 650 },
    { panelId: 'viewport', url: 'Rigapro.html?panel=viewport', screenLabel: 'HDMI-2', left: 2430, top: 215, width: 900, height: 650 },
  ]);
  assert.equal(layout.version, 1);
  assert.equal(layout.windowCount, 2);
  assert.equal(layout.multiMonitor, true);
  assert.equal(validateLayout(layout).ok, true);
  assert.equal(validateLayout({ version: 2, windows: [] }).ok, false);
  assert.equal(validateLayout({ version: 1, windows: [{ url: 'x' }] }).ok, false);
  assert.throws(() => serializeLayout([{ url: 'x' }]), /panelId/);
});

await check('1974 restoreLayout: fake opener ghi đúng 2 lời gọi + features', () => {
  const layout = serializeLayout([
    { panelId: 'timeline', url: 'Rigapro.html?panel=timeline', screenLabel: 'Built-in', left: 100, top: 50, width: 900, height: 650 },
    { panelId: 'viewport', url: 'Rigapro.html?panel=viewport', screenLabel: 'HDMI-2', left: 2430, top: 215, width: 900, height: 650 },
  ]);
  const calls = [];
  const r = restoreLayout(layout, (w) => { calls.push(w); return { fake: true }; });
  assert.equal(r.available, true);
  assert.deepEqual(r.opened, ['timeline', 'viewport']);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].target, 'riga-panel-viewport');
  assert.match(calls[1].features, /left=2430,top=215/);
  const blocked = restoreLayout(layout, () => null);
  assert.equal(blocked.available, false);
  assert.equal(blocked.failed.length, 2);
  assert.match(blocked.failed[0].reason, /popup/);
  assert.equal(restoreLayout({ version: 9, windows: [] }, () => {}).available, false);
});

await check('1974 hàm trình duyệt ở node -> available:false (cần desktop browser)', async () => {
  const d = await getScreenDetailsSafe();
  assert.equal(d.available, false);
  const o = openPopoutPanel({ url: 'Rigapro.html?panel=timeline', panelId: 'timeline' });
  assert.equal(o.available, false);
  assert.match(o.reason, /trình duyệt/);
  const p = await openPanelOnScreen({ url: 'Rigapro.html', panelId: 'x' });
  assert.equal(p.available, false);
  const s = multiMonitorStatus();
  assert.equal(s.browser, false);
  assert.equal(s.capable, false);
});

// ------------------------------------------------------------------ summary ---
console.log('');
console.log(`${pass} passed, ${fail} failed${skipped ? `, ${skipped} skipped` : ''}`);
if (failures.length) console.log(`failures: ${failures.join(', ')}`);
process.exit(fail ? 1 : 0);
