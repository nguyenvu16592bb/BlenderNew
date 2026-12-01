// js/riga2/67-cdg-ui.js — RIGA 2.3 nhom G: Workspace / View / UI
// Phan 1: helper THUAN (Node-testable, khong DOM, khong three) — moi muc
// 🟡 nhom G co 1 helper do duoc: material preview, x-ray mesh, heatmap
// bien dang, FK debug, joint spheres, outliner x2, rig tree x2, track
// tree, operation log, dock state, resize math.
// Phan 2: registerCDG23Panel(root, ctx) — panel DOM that cho integrator
// goi (KHONG sua Rigapro.html). ctx: tat ca field tuy chon; thieu field
// nao thi muc do hien ghi chu "chua co du lieu" thay vi gia vo co.
// Don vi: met / do / giay. Chay duoc tren GitHub Pages (phone).
import { fkPoseWorld } from './66-cdg-complete.js';

export const CDG23_G_VERSION = '2.3-cdg';

// ===========================================================================
// 1923 — Material Preview: du lieu swatch (sphere CSS) tu material that
// ===========================================================================
function hexFromColor(color) {
  if (typeof color === 'number') return `#${(color >>> 0).toString(16).padStart(6, '0')}`;
  if (typeof color === 'string') {
    const s = color.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
    if (/^#[0-9a-fA-F]{3}$/.test(s)) return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
    throw new Error(`hexFromColor: mau string khong hieu '${color}'`);
  }
  if (Array.isArray(color) && color.length >= 3) {
    const c = color.map((v) => Math.round(v <= 1 ? v * 255 : v));
    return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  }
  throw new Error('hexFromColor: mau phai la number 0xRRGGBB / "#rrggbb" / [r,g,b]');
}
function mixHex(hexA, hexB, t) {
  const a = [1, 3, 5].map((i) => parseInt(hexA.slice(i, i + 2), 16));
  const b = [1, 3, 5].map((i) => parseInt(hexB.slice(i, i + 2), 16));
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
// meshes: [{name, material:{color, roughness, metalness}}] hoac
// [{name, color, roughness, metalness}]. Tra swatch: sphereCss la
// radial-gradient (sang o 35%/30% -> base -> toi) — roughness cang cao
// thi highlight cang mo (tron trang nhieu hon), metalness cang cao thi
// toi cang sau.
export function buildMaterialPreviewData(meshes) {
  if (!Array.isArray(meshes)) throw new Error('buildMaterialPreviewData: can mang meshes');
  return meshes.map((m, i) => {
    const mat = m.material || m;
    const hex = hexFromColor(mat.color ?? 0x808080);
    const roughness = typeof mat.roughness === 'number' ? mat.roughness : 0.8;
    const metalness = typeof mat.metalness === 'number' ? mat.metalness : 0;
    const light = mixHex(hex, '#ffffff', 0.35 * (1 - roughness * 0.5));
    const dark = mixHex(hex, '#000000', 0.45 * (0.5 + metalness * 0.5));
    return {
      name: m.name || `mesh_${i}`,
      hex, roughness, metalness,
      sphereCss: `radial-gradient(circle at 35% 30%, ${light}, ${hex} 55%, ${dark})`,
      flatCss: hex,
    };
  });
}

// ===========================================================================
// 1926 — X-Ray Mesh: rieng biet voi X-Ray xuong (1925). X-Ray xuong bat
// skeleton hien len; X-Ray MESH lam mesh trong suot (opacity 0.25,
// depthWrite false) VA AN skeleton di de nhin xuyen mesh. Bat/tat khoi
// phuc trang thai cu (luu tren tung material).
// ctx: {getMeshes() | meshes, getSkeletonHelper() | skeletonHelper}
// Mesh gia trong test: {material: {transparent, opacity, depthWrite}}
// hoac {material: [ ... ]}.
// ===========================================================================
const XRAY_PREV_KEY = '__cdg23XRayPrev';
export function applyXRayMeshMode(ctx, on) {
  if (!ctx || typeof ctx !== 'object') throw new Error('applyXRayMeshMode: can ctx');
  const meshes = typeof ctx.getMeshes === 'function' ? ctx.getMeshes() : (ctx.meshes || []);
  const skeleton = typeof ctx.getSkeletonHelper === 'function'
    ? ctx.getSkeletonHelper() : (ctx.skeletonHelper || null);
  let count = 0;
  for (const mesh of meshes) {
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (!mat || typeof mat !== 'object') continue;
      if (on) {
        if (!mat[XRAY_PREV_KEY]) {
          mat[XRAY_PREV_KEY] = {
            transparent: mat.transparent, opacity: mat.opacity, depthWrite: mat.depthWrite,
          };
        }
        mat.transparent = true;
        mat.opacity = 0.25;
        mat.depthWrite = false;
      } else if (mat[XRAY_PREV_KEY]) {
        Object.assign(mat, mat[XRAY_PREV_KEY]);
        delete mat[XRAY_PREV_KEY];
      } else {
        mat.transparent = false;
        mat.opacity = 1;
        mat.depthWrite = true;
      }
      count++;
    }
  }
  let skeletonHidden = false;
  if (skeleton && typeof skeleton === 'object') {
    if (on) {
      if (skeleton.visible !== false) skeleton[XRAY_PREV_KEY] = { visible: skeleton.visible };
      skeleton.visible = false;
      skeletonHidden = true;
    } else if (skeleton[XRAY_PREV_KEY]) {
      skeleton.visible = skeleton[XRAY_PREV_KEY].visible;
      delete skeleton[XRAY_PREV_KEY];
    }
  }
  return { on: !!on, materialsChanged: count, meshesChanged: meshes.length, skeletonHidden };
}

// ===========================================================================
// 1927 — Deformation View: heatmap bien dang theo clip — moi xuong lay
// do lech xoay lon nhat (do) qua cac frame, heat = maxDeg / maxDegScale.
// Mau: xanh (0) -> vang (0.5) -> do (1).
// ===========================================================================
export function heatColor(heat) {
  const h = Math.max(0, Math.min(1, heat));
  const lerp = (a, b, t) => Math.round(a + (b - a) * t);
  const GREEN = [34, 197, 94]; const YELLOW = [234, 179, 8]; const RED = [239, 68, 68];
  let c;
  if (h < 0.5) c = GREEN.map((v, i) => lerp(v, YELLOW[i], h / 0.5));
  else c = YELLOW.map((v, i) => lerp(v, RED[i], (h - 0.5) / 0.5));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
export function buildDeformationHeatmap(clip, profile, opts = {}) {
  if (!clip || !clip.tracks) throw new Error('buildDeformationHeatmap: can clip thuan');
  const maxDegScale = opts.maxDegScale ?? 90;
  const bones = [];
  for (const [name, tr] of Object.entries(clip.tracks)) {
    if (!Array.isArray(tr.rotationsDeg)) continue;
    let maxDeg = 0;
    for (const r of tr.rotationsDeg) {
      maxDeg = Math.max(maxDeg, Math.hypot(r[0], r[1], r[2]));
    }
    const heat = Math.max(0, Math.min(1, maxDeg / maxDegScale));
    bones.push({ name, maxDeg: +maxDeg.toFixed(2), heat: +heat.toFixed(3), color: heatColor(heat) });
  }
  bones.sort((a, b) => b.maxDeg - a.maxDeg);
  return {
    clip: clip.name || '', bones,
    worstBone: bones[0]?.name || null,
    maxDeg: bones[0]?.maxDeg ?? 0,
    maxHeat: bones[0]?.heat ?? 0,
  };
}

// ===========================================================================
// 1930 — FK Debug View: overlay FK — vi tri the gioi + goc tung xuong,
// kiem gioi han ban le (hinge) co vuot min/max khong.
// ===========================================================================
export function buildFkDebugOverlay(pose, profile) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('buildFkDebugOverlay: can profile');
  const world = fkPoseWorld(profile, pose || {});
  const bones = [];
  const outOfRange = [];
  for (const b of profile.bones) {
    const w = world.get(b.name);
    const rotDeg = (pose && pose[b.name]?.rotDeg) ? [...pose[b.name].rotDeg] : [0, 0, 0];
    let hinge = null;
    if (b.hingeAxis) {
      const axisIdx = { x: 0, y: 1, z: 2 }[b.hingeAxis] ?? 0;
      const angle = rotDeg[axisIdx];
      const within = angle >= (b.minDeg ?? -Infinity) && angle <= (b.maxDeg ?? Infinity);
      hinge = {
        axis: b.hingeAxis, minDeg: b.minDeg, maxDeg: b.maxDeg, angle, within,
      };
      if (!within) outOfRange.push(b.name);
    }
    bones.push({ name: b.name, worldPos: w ? [...w.pos] : null, rotDeg, hinge });
  }
  return { bones, outOfRange, outOfRangeCount: outOfRange.length };
}

// ===========================================================================
// 1934 — Joint Only View: spec hinh cau khop — ban kinh theo lengthM,
// kep [0.015, 0.05] m; mau theo phia (L xanh, R cam, giua xam).
// ===========================================================================
export function jointSphereSpecs(bones) {
  if (!Array.isArray(bones)) throw new Error('jointSphereSpecs: can mang bones');
  return bones.map((b) => {
    const len = typeof b.lengthM === 'number' ? b.lengthM : 0.1;
    const radiusM = Math.max(0.015, Math.min(0.05, len * 0.35));
    const side = b.side || (/_L$/.test(b.name) ? 'L' : /_R$/.test(b.name) ? 'R' : 'C');
    const color = side === 'L' ? '#3b82f6' : side === 'R' ? '#f97316' : '#9ca3af';
    return { name: b.name, restPos: [...(b.pos || [0, 0, 0])], radiusM: +radiusM.toFixed(4), color, side };
  });
}

// ===========================================================================
// 1936 — Scene Outliner: cay scene (mesh / light / camera / bone / group)
// 1937 — Character Outliner: skeleton gom theo bo phan + clip + material
// ===========================================================================
function namesOf(list) {
  if (!Array.isArray(list)) return [];
  return list.map((x) => (typeof x === 'string' ? x : (x?.name || String(x))));
}
export function buildSceneOutliner(data = {}) {
  const sections = [];
  const add = (title, type, list) => {
    const items = namesOf(list);
    if (items.length > 0) sections.push({ title, type, count: items.length, items });
  };
  add('Meshes', 'mesh', data.meshes);
  add('Lights', 'light', data.lights);
  add('Cameras', 'camera', data.cameras);
  add('Bones', 'bone', data.bones);
  add('Groups', 'group', data.groups);
  const total = sections.reduce((s, x) => s + x.count, 0);
  return { sections, total };
}
const PART_RULES = [
  [/^(hips|spine|chest|neck|head|pelvis)/, 'Torso'],
  [/^(shoulder|upperArm|lowerArm|hand|thumb|index|middle|ring|pinky|finger|palm|wrist)_?L/i, 'Arm L'],
  [/^(shoulder|upperArm|lowerArm|hand|thumb|index|middle|ring|pinky|finger|palm|wrist)_?R/i, 'Arm R'],
  [/^(upperLeg|lowerLeg|foot|toe|ankle|heel)_?L/i, 'Leg L'],
  [/^(upperLeg|lowerLeg|foot|toe|ankle|heel)_?R/i, 'Leg R'],
  [/^(tail|wing|tentacle|hair|cloth)/i, 'Creature / Secondary'],
];
export function bonePart(name) {
  for (const [re, part] of PART_RULES) if (re.test(name)) return part;
  return 'Other';
}
export function buildCharacterOutliner(profile, clips = [], materials = []) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('buildCharacterOutliner: can profile');
  const byPart = new Map();
  for (const b of profile.bones) {
    const part = bonePart(b.name);
    if (!byPart.has(part)) byPart.set(part, []);
    byPart.get(part).push(b.name);
  }
  const parts = [...byPart.entries()].map(([part, bones]) => ({ part, count: bones.length, bones }));
  return {
    parts,
    clips: namesOf(clips),
    materials: namesOf(materials),
    boneCount: profile.bones.length,
  };
}

// ===========================================================================
// 1940 — Rig Controls Tree: cay dieu khien (IK target / pole / controller)
// 1941 — IK/FK Tree: cay chuoi IK kem blend IK<->FK
// ===========================================================================
export function buildRigControlsTree(controlData = {}) {
  const children = [];
  const add = (label, type, list) => {
    const items = namesOf(list);
    children.push({ label, type, count: items.length, items });
  };
  add('IK Targets', 'ikTarget', controlData.ikTargets);
  add('Pole Vectors', 'pole', controlData.poles);
  add('Controllers', 'controller', controlData.controllers);
  return { root: 'Rig Controls', children, total: children.reduce((s, x) => s + x.count, 0) };
}
export function buildIkFkTree(profile, blends = {}) {
  if (!profile || !profile.ikChains) throw new Error('buildIkFkTree: profile khong co ikChains');
  const chains = Array.isArray(profile.ikChains)
    ? profile.ikChains
    : Object.entries(profile.ikChains).map(([id, c]) => ({ id, ...c }));
  return chains.map((c) => {
    const bones = [c.root, c.mid, c.end, c.effector].filter(Boolean);
    const blend = typeof blends[c.id] === 'number' ? blends[c.id] : 0.5;
    return {
      id: c.id || c.name || '',
      bones, pole: c.pole || null,
      blend, mode: blend >= 0.5 ? 'IK' : 'FK',
    };
  });
}

// ===========================================================================
// 1947 — Animation Track Tree: cay track theo xuong — so key + bien do
// ===========================================================================
export function buildTrackTree(clip) {
  if (!clip || !clip.tracks) throw new Error('buildTrackTree: can clip thuan');
  const bones = [];
  let totalKeys = 0;
  for (const [name, tr] of Object.entries(clip.tracks)) {
    const keys = Array.isArray(tr.times) ? tr.times.length : 0;
    totalKeys += keys;
    const rangeDeg = [0, 1, 2].map((k) => {
      if (!Array.isArray(tr.rotationsDeg) || tr.rotationsDeg.length === 0) return 0;
      const vals = tr.rotationsDeg.map((r) => r[k]);
      return +(Math.max(...vals) - Math.min(...vals)).toFixed(2);
    });
    bones.push({
      name, keys, rangeDeg,
      hasPosition: Array.isArray(tr.positions) && tr.positions.length > 0,
    });
  }
  bones.sort((a, b) => b.keys - a.keys || a.name.localeCompare(b.name));
  return { clip: clip.name || '', duration: clip.duration ?? 0, bones, totalKeys };
}

// ===========================================================================
// 1966 — Operation History: log moi thao tac (import/clip/pose/export/
// view/rig...), khong chi snapshot pose nhu History panel cu.
// ===========================================================================
export function createOperationLog() {
  const entries = [];
  let seq = 0;
  return {
    log(type, detail = '') {
      if (!type || typeof type !== 'string') throw new Error('operationLog.log: can type string');
      const e = { seq: ++seq, type, detail: String(detail), at: Date.now() };
      entries.push(e);
      return e;
    },
    list() { return [...entries]; },
    countBy(type) { return entries.filter((e) => e.type === type).length; },
    get count() { return entries.length; },
    clear() { entries.length = 0; seq = 0; },
  };
}

// ===========================================================================
// 1971 — Panel Docking: may trang thai dock/float (thuan, test duoc)
// 1972 — Panel Resizing: toan resize kep gioi han (thuan, test duoc)
// ===========================================================================
const DOCK_ZONES = ['left', 'right', 'bottom', 'float'];
export function createDockState(panelIds = []) {
  const panels = new Map();
  for (const id of panelIds) panels.set(id, { zone: 'right', x: 0, y: 0, w: 320, h: 480 });
  return {
    dock(id, zone) {
      if (!DOCK_ZONES.includes(zone)) throw new Error(`dock: zone phai la ${DOCK_ZONES.join('/')}, nhan '${zone}'`);
      const p = panels.get(id);
      if (!p) throw new Error(`dock: khong co panel '${id}'`);
      p.zone = zone;
      if (zone !== 'float') { p.x = 0; p.y = 0; }
      return { ...p };
    },
    float(id, x, y, w, h) {
      const p = panels.get(id);
      if (!p) throw new Error(`float: khong co panel '${id}'`);
      p.zone = 'float';
      p.x = x; p.y = y;
      if (typeof w === 'number') p.w = w;
      if (typeof h === 'number') p.h = h;
      return { ...p };
    },
    get(id) {
      const p = panels.get(id);
      if (!p) throw new Error(`dock.get: khong co panel '${id}'`);
      return { ...p };
    },
    list() { return [...panels.entries()].map(([id, p]) => ({ id, ...p })); },
    zones: [...DOCK_ZONES],
  };
}
export function computeResize(current, delta, limits = {}) {
  const minW = limits.minW ?? 200; const maxW = limits.maxW ?? 1200;
  const minH = limits.minH ?? 150; const maxH = limits.maxH ?? 1000;
  const w = Math.max(minW, Math.min(maxW, current.w + (delta.dx || 0)));
  const h = Math.max(minH, Math.min(maxH, current.h + (delta.dy || 0)));
  return { w, h, clampedW: w !== current.w + (delta.dx || 0), clampedH: h !== current.h + (delta.dy || 0) };
}

// ===========================================================================
// PANEL DOM — registerCDG23Panel(root, ctx)
// ctx (tat ca tuy chon): getState, getScene, getRigGroup, getSkeletonHelper,
// getBones, getMeshes, getLights, getCamera, getClips, getHistory,
// getViewMode, setViewMode, setXRay, switchWorkspace, toast, logOperation,
// onJointSelect, THREE, profile, clips, meshes, controlData.
// Thieu field nao -> muc do hien ghi chu, khong gia vo.
// Tra ve {element, log, dock, refresh} de integrator/test dung.
// ===========================================================================
function mk(doc, tag, className, text) {
  const el = doc.createElement(tag);
  if (className) el.className = className;
  if (text != null) el.textContent = text;
  return el;
}
function note(doc, text) {
  return mk(doc, 'div', 'cdg23-note', text);
}
function treeList(doc, nodes) {
  // nodes: [{label, count?, children?|items?}] -> ul long nhau.
  const ul = mk(doc, 'ul', 'cdg23-tree');
  for (const n of nodes) {
    const li = mk(doc, 'li', 'cdg23-tree-node');
    const label = n.label + (typeof n.count === 'number' ? ` (${n.count})` : '');
    li.appendChild(mk(doc, 'span', 'cdg23-tree-label', label));
    const kids = n.children || (n.items ? n.items.map((x) => ({ label: x })) : []);
    if (kids.length > 0) li.appendChild(treeList(doc, kids));
    ul.appendChild(li);
  }
  return ul;
}

export function registerCDG23Panel(root, ctx = {}) {
  const doc = root.ownerDocument || (typeof document !== 'undefined' ? document : null);
  if (!doc || typeof doc.createElement !== 'function') throw new Error('registerCDG23Panel: can DOM document (root.ownerDocument)');
  if (!root || typeof root.appendChild !== 'function') throw new Error('registerCDG23Panel: can root element');

  const log = createOperationLog();
  const dock = createDockState(['cdg23']);
  const logOp = (type, detail) => {
    log.log(type, detail);
    if (typeof ctx.logOperation === 'function') { try { ctx.logOperation(type, detail); } catch (_) { /* ctx log loi: bo qua, log rieng van giu */ } }
    renderHistory();
  };

  const panel = mk(doc, 'div', 'cdg23-panel');
  panel.dataset.panel = 'cdg23';
  panel.style.width = '320px';
  const header = mk(doc, 'div', 'cdg23-header', 'CDG 2.3 — Workspace / View / UI');
  panel.appendChild(header);

  const sections = {};
  function addSection(id, title) {
    const sec = mk(doc, 'section', 'cdg23-section');
    sec.dataset.section = id;
    sec.appendChild(mk(doc, 'h3', 'cdg23-section-title', title));
    const body = mk(doc, 'div', 'cdg23-section-body');
    sec.appendChild(body);
    panel.appendChild(sec);
    sections[id] = body;
    return body;
  }

  // --- 1923 Material Preview ---
  const matBody = addSection('material-preview', '1923 · Material Preview');
  function renderMaterials() {
    matBody.textContent = '';
    let meshes = [];
    try { meshes = typeof ctx.getMeshes === 'function' ? ctx.getMeshes() : (ctx.meshes || []); } catch (_) { meshes = []; }
    if (!Array.isArray(meshes) || meshes.length === 0) {
      matBody.appendChild(note(doc, 'Chưa có mesh nào — import GLB/FBX để xem material preview.'));
      return;
    }
    let data = [];
    try { data = buildMaterialPreviewData(meshes); } catch (e) { matBody.appendChild(note(doc, `Không đọc được material: ${e.message}`)); return; }
    const grid = mk(doc, 'div', 'cdg23-swatch-grid');
    for (const d of data) {
      const cell = mk(doc, 'div', 'cdg23-swatch-cell');
      const ball = mk(doc, 'div', 'cdg23-swatch-ball');
      ball.style.background = d.sphereCss;
      ball.title = `${d.name} — ${d.hex} rough ${d.roughness} metal ${d.metalness}`;
      cell.appendChild(ball);
      cell.appendChild(mk(doc, 'div', 'cdg23-swatch-name', `${d.name} · ${d.hex}`));
      grid.appendChild(cell);
    }
    matBody.appendChild(grid);
    logOp('view', `material preview: ${data.length} material`);
  }

  // --- 1926 X-Ray Mesh (rieng voi X-Ray xuong) ---
  const xrayBody = addSection('xray-mesh', '1926 · X-Ray Mesh');
  let xrayOn = false;
  const xrayBtn = mk(doc, 'button', 'cdg23-btn', 'Bật X-Ray Mesh');
  xrayBtn.dataset.action = 'xray-mesh';
  xrayBtn.addEventListener('click', () => {
    xrayOn = !xrayOn;
    const res = applyXRayMeshMode(ctx, xrayOn);
    xrayBtn.textContent = xrayOn ? 'Tắt X-Ray Mesh' : 'Bật X-Ray Mesh';
    xrayBtn.dataset.state = xrayOn ? 'on' : 'off';
    logOp('view', `x-ray mesh ${xrayOn ? 'bật' : 'tắt'}: ${res.materialsChanged} material, skeleton ${res.skeletonHidden ? 'ẩn' : 'hiện'}`);
  });
  xrayBody.appendChild(xrayBtn);
  xrayBody.appendChild(note(doc, 'Mesh trong suốt (opacity 0.25) + ẩn skeleton — ngược với X-Ray xương (hiện skeleton).'));

  // --- 1927 Deformation View (heatmap) ---
  const heatBody = addSection('deform-view', '1927 · Deformation View');
  function renderHeatmap() {
    heatBody.textContent = '';
    let clips = [];
    try { clips = typeof ctx.getClips === 'function' ? ctx.getClips() : (ctx.clips || []); } catch (_) { clips = []; }
    const profile = ctx.profile || (typeof ctx.getProfile === 'function' ? ctx.getProfile() : null);
    const clip = Array.isArray(clips) && clips.length > 0 ? clips[0] : null;
    if (!clip || !profile) {
      heatBody.appendChild(note(doc, 'Chưa có clip + profile — chọn 1 clip để xem heatmap biến dạng.'));
      return;
    }
    let heat;
    try { heat = buildDeformationHeatmap(clip, profile); } catch (e) { heatBody.appendChild(note(doc, `Không tính được heatmap: ${e.message}`)); return; }
    heatBody.appendChild(mk(doc, 'div', 'cdg23-heat-summary',
      `Clip ${heat.clip} — xương lệch nhiều nhất: ${heat.worstBone || '—'} (${heat.maxDeg}°)`));
    const table = mk(doc, 'div', 'cdg23-heat-table');
    for (const b of heat.bones.slice(0, 12)) {
      const row = mk(doc, 'div', 'cdg23-heat-row');
      row.appendChild(mk(doc, 'span', 'cdg23-heat-name', b.name));
      const bar = mk(doc, 'div', 'cdg23-heat-bar');
      bar.style.width = `${Math.round(b.heat * 100)}%`;
      bar.style.background = b.color;
      row.appendChild(bar);
      row.appendChild(mk(doc, 'span', 'cdg23-heat-val', `${b.maxDeg}°`));
      table.appendChild(row);
    }
    heatBody.appendChild(table);
    logOp('view', `deformation heatmap: ${heat.clip}, worst ${heat.worstBone} ${heat.maxDeg}°`);
  }

  // --- 1930 FK Debug View ---
  const fkBody = addSection('fk-debug', '1930 · FK Debug View');
  let fkOn = false;
  const fkBtn = mk(doc, 'button', 'cdg23-btn', 'Hiện FK Debug Overlay');
  fkBtn.dataset.action = 'fk-debug';
  fkBtn.addEventListener('click', () => {
    fkOn = !fkOn;
    fkBtn.textContent = fkOn ? 'Ẩn FK Debug Overlay' : 'Hiện FK Debug Overlay';
    renderFk();
  });
  fkBody.appendChild(fkBtn);
  const fkList = mk(doc, 'div', 'cdg23-fk-list');
  fkBody.appendChild(fkList);
  function renderFk() {
    fkList.textContent = '';
    if (!fkOn) return;
    const profile = ctx.profile || (typeof ctx.getProfile === 'function' ? ctx.getProfile() : null);
    const pose = typeof ctx.getPose === 'function' ? ctx.getPose() : (ctx.pose || {});
    if (!profile) { fkList.appendChild(note(doc, 'Chưa có profile — import rig trước.')); return; }
    let ov;
    try { ov = buildFkDebugOverlay(pose, profile); } catch (e) { fkList.appendChild(note(doc, `Không tính được FK overlay: ${e.message}`)); return; }
    fkList.appendChild(mk(doc, 'div', 'cdg23-fk-summary',
      `${ov.bones.length} xương — ${ov.outOfRangeCount} xương vượt giới hạn hinge`));
    for (const b of ov.bones) {
      const line = mk(doc, 'div', 'cdg23-fk-line' + (b.hinge && !b.hinge.within ? ' cdg23-fk-bad' : ''));
      line.textContent = `${b.name} [${b.worldPos ? b.worldPos.map((v) => v.toFixed(2)).join(', ') : '—'}] rot [${b.rotDeg.join(', ')}]${b.hinge ? ` hinge ${b.hinge.axis} ${b.hinge.angle}° (${b.hinge.minDeg}..${b.hinge.maxDeg}) ${b.hinge.within ? 'OK' : 'VƯỢT'}` : ''}`;
      fkList.appendChild(line);
    }
    logOp('view', `fk debug overlay: ${ov.outOfRangeCount} xương vượt hinge`);
  }

  // --- 1934 Joint Only View ---
  const jointBody = addSection('joint-only', '1934 · Joint Only View');
  let jointOn = false;
  let jointGroup = null;
  const jointBtn = mk(doc, 'button', 'cdg23-btn', 'Hiện Joint Spheres');
  jointBtn.dataset.action = 'joint-spheres';
  jointBtn.addEventListener('click', () => {
    jointOn = !jointOn;
    jointBtn.textContent = jointOn ? 'Ẩn Joint Spheres' : 'Hiện Joint Spheres';
    renderJoints();
  });
  jointBody.appendChild(jointBtn);
  const jointList = mk(doc, 'div', 'cdg23-joint-list');
  jointBody.appendChild(jointList);
  function renderJoints() {
    jointList.textContent = '';
    if (!jointOn) {
      if (jointGroup && typeof ctx.getScene === 'function') {
        try { ctx.getScene().remove(jointGroup); } catch (_) { /* scene loi: bo qua */ }
        jointGroup = null;
      }
      return;
    }
    const profile = ctx.profile || (typeof ctx.getProfile === 'function' ? ctx.getProfile() : null);
    if (!profile) { jointList.appendChild(note(doc, 'Chưa có profile — import rig trước.')); return; }
    const specs = jointSphereSpecs(profile.bones);
    // Co THREE + scene that: ve hinh cau that trong viewport.
    const THREE = ctx.THREE;
    const scene = typeof ctx.getScene === 'function' ? ctx.getScene() : null;
    if (THREE && scene && typeof scene.add === 'function') {
      try {
        jointGroup = new THREE.Group();
        const world = fkPoseWorld(profile, {});
        for (const s of specs) {
          const geo = new THREE.SphereGeometry(s.radiusM, 12, 8);
          const mat = new THREE.MeshBasicMaterial({ color: s.color });
          const mesh = new THREE.Mesh(geo, mat);
          const wp = world.get(s.name)?.pos || s.restPos;
          mesh.position.set(wp[0], wp[1], wp[2]);
          mesh.name = `joint_${s.name}`;
          jointGroup.add(mesh);
        }
        scene.add(jointGroup);
        jointList.appendChild(mk(doc, 'div', 'cdg23-joint-summary', `${specs.length} hình cầu khớp đã vẽ trong viewport (r 0.015–0.05 m).`));
      } catch (e) {
        jointGroup = null;
        jointList.appendChild(note(doc, `Không vẽ được sphere 3D (${e.message}) — hiện spec dạng danh sách:`));
        renderJointSpecs(jointList, specs);
      }
    } else {
      renderJointSpecs(jointList, specs);
    }
    logOp('view', `joint only view: ${specs.length} spheres`);
  }
  function renderJointSpecs(parent, specs) {
    for (const s of specs) {
      parent.appendChild(mk(doc, 'div', 'cdg23-joint-line',
        `${s.name} — r ${s.radiusM} m · ${s.side} · ${s.color}`));
    }
  }

  // --- 1936 Scene Outliner ---
  const sceneBody = addSection('scene-outliner', '1936 · Scene Outliner');
  function renderSceneOutliner() {
    sceneBody.textContent = '';
    let data = {};
    try { data = typeof ctx.getSceneData === 'function' ? ctx.getSceneData() : (ctx.sceneData || {}); } catch (_) { data = {}; }
    if (!data.meshes && !data.lights && !data.cameras && !data.bones) {
      const meshes = typeof ctx.getMeshes === 'function' ? ctx.getMeshes() : (ctx.meshes || []);
      const profile = ctx.profile || (typeof ctx.getProfile === 'function' ? ctx.getProfile() : null);
      data = { meshes, bones: profile ? profile.bones.map((b) => b.name) : [] };
    }
    const out = buildSceneOutliner(data);
    if (out.total === 0) { sceneBody.appendChild(note(doc, 'Scene trống — chưa có mesh/bone nào.')); return; }
    sceneBody.appendChild(treeList(doc, out.sections.map((s) => ({ label: s.title, count: s.count, items: s.items }))));
    logOp('view', `scene outliner: ${out.total} node`);
  }

  // --- 1937 Character Outliner ---
  const charBody = addSection('character-outliner', '1937 · Character Outliner');
  function renderCharOutliner() {
    charBody.textContent = '';
    const profile = ctx.profile || (typeof ctx.getProfile === 'function' ? ctx.getProfile() : null);
    if (!profile) { charBody.appendChild(note(doc, 'Chưa có nhân vật — import rig trước.')); return; }
    let clips = [];
    try { clips = typeof ctx.getClips === 'function' ? ctx.getClips() : (ctx.clips || []); } catch (_) { clips = []; }
    let materials = [];
    try { materials = typeof ctx.getMaterials === 'function' ? ctx.getMaterials() : (ctx.materials || []); } catch (_) { materials = []; }
    const out = buildCharacterOutliner(profile, clips, materials);
    charBody.appendChild(treeList(doc, [
      { label: 'Skeleton', count: out.boneCount, children: out.parts.map((p) => ({ label: p.part, count: p.count, items: p.bones })) },
      { label: 'Clips', count: out.clips.length, items: out.clips },
      { label: 'Materials', count: out.materials.length, items: out.materials },
    ]));
    logOp('view', `character outliner: ${out.boneCount} xương, ${out.clips.length} clip`);
  }

  // --- 1940 Rig Controls Tree ---
  const rigBody = addSection('rig-controls-tree', '1940 · Rig Controls Tree');
  function renderRigTree() {
    rigBody.textContent = '';
    let controlData = {};
    try { controlData = typeof ctx.getControlData === 'function' ? ctx.getControlData() : (ctx.controlData || {}); } catch (_) { controlData = {}; }
    const tree = buildRigControlsTree(controlData);
    if (tree.total === 0) { rigBody.appendChild(note(doc, 'Chưa có IK target / pole / controller nào.')); return; }
    rigBody.appendChild(treeList(doc, [{ label: tree.root, count: tree.total, children: tree.children.map((c) => ({ label: c.label, count: c.count, items: c.items })) }]));
  }

  // --- 1941 IK/FK Tree ---
  const ikfkBody = addSection('ikfk-tree', '1941 · IK/FK Tree');
  function renderIkFkTree() {
    ikfkBody.textContent = '';
    const profile = ctx.profile || (typeof ctx.getProfile === 'function' ? ctx.getProfile() : null);
    if (!profile || !profile.ikChains) { ikfkBody.appendChild(note(doc, 'Profile không có ikChains.')); return; }
    let blends = {};
    try { blends = typeof ctx.getIkFkBlends === 'function' ? ctx.getIkFkBlends() : (ctx.ikFkBlends || {}); } catch (_) { blends = {}; }
    const tree = buildIkFkTree(profile, blends);
    ikfkBody.appendChild(treeList(doc, tree.map((c) => ({
      label: `${c.id} — ${c.mode} (${Math.round(c.blend * 100)}%)`,
      count: c.bones.length,
      items: c.bones,
    }))));
  }

  // --- 1947 Animation Track Tree ---
  const trackBody = addSection('track-tree', '1947 · Animation Track Tree');
  function renderTrackTree() {
    trackBody.textContent = '';
    let clips = [];
    try { clips = typeof ctx.getClips === 'function' ? ctx.getClips() : (ctx.clips || []); } catch (_) { clips = []; }
    const clip = Array.isArray(clips) && clips.length > 0 ? clips[0] : null;
    if (!clip) { trackBody.appendChild(note(doc, 'Chưa có clip — tạo/chọn 1 clip để xem track tree.')); return; }
    const tree = buildTrackTree(clip);
    trackBody.appendChild(mk(doc, 'div', 'cdg23-track-summary',
      `Clip ${tree.clip} — ${tree.duration}s, ${tree.bones.length} xương, ${tree.totalKeys} key`));
    trackBody.appendChild(treeList(doc, tree.bones.map((b) => ({
      label: `${b.name} — ${b.keys} key, range [${b.rangeDeg.join(', ')}]°${b.hasPosition ? ' +pos' : ''}`,
    }))));
  }

  // --- 1966 Operation History ---
  const histBody = addSection('op-history', '1966 · Operation History');
  const histList = mk(doc, 'ol', 'cdg23-history');
  histBody.appendChild(histList);
  const histClear = mk(doc, 'button', 'cdg23-btn', 'Xóa lịch sử');
  histClear.dataset.action = 'history-clear';
  histClear.addEventListener('click', () => { log.clear(); renderHistory(); });
  histBody.appendChild(histClear);
  function renderHistory() {
    if (!histList) return;
    histList.textContent = '';
    for (const e of log.list().slice(-20)) {
      histList.appendChild(mk(doc, 'li', 'cdg23-history-item', `#${e.seq} [${e.type}] ${e.detail}`));
    }
  }

  // --- 1971 Panel Docking + 1972 Panel Resizing ---
  const dockBody = addSection('dock-resize', '1971 · Docking & 1972 · Resizing');
  const dockRow = mk(doc, 'div', 'cdg23-dock-row');
  for (const zone of dock.zones) {
    const b = mk(doc, 'button', 'cdg23-btn', zone === 'float' ? 'Nổi' : { left: 'Trái', right: 'Phải', bottom: 'Dưới' }[zone]);
    b.dataset.action = `dock-${zone}`;
    b.addEventListener('click', () => {
      dock.dock('cdg23', zone);
      if (zone === 'float') { panel.style.position = 'absolute'; panel.style.left = '40px'; panel.style.top = '40px'; }
      else { panel.style.position = ''; panel.style.left = ''; panel.style.top = ''; }
      panel.dataset.dock = zone;
      logOp('view', `dock panel: ${zone}`);
    });
    dockRow.appendChild(b);
  }
  dockBody.appendChild(dockRow);
  const resizeState = { w: 320, h: 480 };
  const grip = mk(doc, 'div', 'cdg23-resize-grip', '↔ Kéo để đổi cỡ');
  grip.dataset.action = 'resize-grip';
  grip.addEventListener('mousedown', (e) => {
    if (typeof e.preventDefault === 'function') e.preventDefault();
    const startX = e.clientX || 0;
    const startY = e.clientY || 0;
    const startW = resizeState.w;
    const startH = resizeState.h;
    const onMove = (ev) => {
      const r = computeResize({ w: startW, h: startH }, { dx: (ev.clientX || 0) - startX, dy: (ev.clientY || 0) - startY });
      resizeState.w = r.w; resizeState.h = r.h;
      panel.style.width = `${r.w}px`;
      panel.style.height = `${r.h}px`;
    };
    const onUp = () => {
      if (typeof doc.removeEventListener === 'function') {
        doc.removeEventListener('mousemove', onMove);
        doc.removeEventListener('mouseup', onUp);
      }
      logOp('view', `resize panel: ${resizeState.w}x${resizeState.h}`);
    };
    if (typeof doc.addEventListener === 'function') {
      doc.addEventListener('mousemove', onMove);
      doc.addEventListener('mouseup', onUp);
    }
  });
  dockBody.appendChild(grip);

  function refresh() {
    renderMaterials();
    renderHeatmap();
    renderSceneOutliner();
    renderCharOutliner();
    renderRigTree();
    renderIkFkTree();
    renderTrackTree();
    renderHistory();
  }

  root.appendChild(panel);
  refresh();
  logOp('view', 'cdg23 panel mở');
  return { element: panel, log, dock, resizeState, refresh, version: CDG23_G_VERSION };
}
