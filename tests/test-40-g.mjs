// test-40-g.mjs — Kiem nhanh nhom G, module 40-feature-map (RIGA 2.1).
// Chay: node tests/test-40-g.mjs  (trong ~/workspace/blendernew-rig-v2/)
// Node thuan, khong browser, khong three.
// Kiem: summary tinh dung % tu rows mau; byGroup (group co san + suy ra tu
// id); byLevel (level co san + 'unassigned'); search (ten, id, module,
// khong phan biet hoa/thuong, query rong); gaps (chi ❌, uu tien truoc roi
// id tang dan); du lieu sai -> throw; rows rong -> 0.
// Exit 1 neu co FAIL.
import {
  featureMapSummary,
  featureMapByGroup,
  featureMapByLevel,
  featureMapSearch,
  featureMapGaps,
  groupForId,
} from '../js/riga2/40-feature-map.js';

let pass = 0;
let fail = 0;
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (cond) pass++;
  else fail++;
}
function throws(name, fn) {
  let ok = false;
  try {
    fn();
  } catch {
    ok = true;
  }
  check(name, ok);
}

// Rows mau: 10 muc, tron ca 3 trang thai, ca group/level/priority co va thieu.
const ROWS = [
  { id: 1901, name: '3D Perspective View', status: 'done', module: 'Rigapro.html', fn: 'PerspectiveCamera', note: '', group: 'views', level: 'Level 1' },
  { id: 1902, name: 'Orthographic View', status: 'done', module: 'Rigapro.html', fn: 'setOrtho', note: '', group: 'views', level: 'Level 1' },
  { id: 1909, name: 'Camera View', status: 'missing', module: '', fn: '', note: 'khong co camera luu san', group: 'views', level: 'Level 1', priority: 'low' },
  { id: 1918, name: 'Local Axis', status: 'missing', module: '', fn: '', note: '', group: 'views', priority: 'high' },
  { id: 1924, name: 'Rendered Preview', status: 'missing', module: '', fn: '', note: 'can renderer that', group: 'view-modes', priority: 'high' },
  { id: 1928, name: 'Weight Paint View', status: 'missing', module: '', fn: '', note: 'rigid-segment, khong weight that', group: 'view-modes', priority: 'medium' },
  { id: 1923, name: 'Material Preview', status: 'partial', module: 'Rigapro.html', fn: 'viewport', note: 'hien material, khong panel preview', group: 'view-modes' },
  { id: 1938, name: 'Skeleton Hierarchy', status: 'done', module: 'Rigapro.html', fn: 'renderBoneTree', note: '', group: 'outliner', level: 'Level 1' },
  { id: 1951, name: 'Rigging Workspace', status: 'done', module: 'Rigapro.html', fn: 'switchWorkspace', note: '', group: 'workspaces', level: 'Level 1' },
  { id: 1967, name: 'Autosave', status: 'missing', module: '', fn: '', note: 'CONTRACT cam localStorage', group: 'studio' },
];

// --- summary ---
const s = featureMapSummary(ROWS);
check('summary: total=10', s.total === 10, `total=${s.total}`);
check('summary: done=4 partial=1 missing=5', s.done === 4 && s.partial === 1 && s.missing === 5,
  `done=${s.done} partial=${s.partial} missing=${s.missing}`);
check('summary: pctDone=40', s.pctDone === 40, `pctDone=${s.pctDone}`);
check('summary: pctPartial=10', s.pctPartial === 10, `pctPartial=${s.pctPartial}`);
check('summary: pctMissing=50', s.pctMissing === 50, `pctMissing=${s.pctMissing}`);
check('summary: pctDoneOrPartial=50', s.pctDoneOrPartial === 50, `pctDoneOrPartial=${s.pctDoneOrPartial}`);

// % le: 1/3 -> 33.3 (lam tron 1 chu so thap phan).
const third = featureMapSummary([
  { id: 1, name: 'A', status: 'done', module: '', fn: '', note: '' },
  { id: 2, name: 'B', status: 'missing', module: '', fn: '', note: '' },
  { id: 3, name: 'C', status: 'missing', module: '', fn: '', note: '' },
]);
check('summary: 1/3 lam tron 33.3%', third.pctDone === 33.3, `pctDone=${third.pctDone}`);

const empty = featureMapSummary([]);
check('summary: rows rong -> 0 het, % = 0',
  empty.total === 0 && empty.done === 0 && empty.pctDone === 0 && empty.pctDoneOrPartial === 0,
  JSON.stringify(empty));

// --- byGroup ---
const byGroup = featureMapByGroup(ROWS);
check('byGroup: views 2/0/2', byGroup.views.total === 4 && byGroup.views.done === 2 && byGroup.views.missing === 2,
  JSON.stringify(byGroup.views));
check('byGroup: view-modes 0/1/2', byGroup['view-modes'].total === 3 && byGroup['view-modes'].partial === 1 && byGroup['view-modes'].missing === 2,
  JSON.stringify(byGroup['view-modes']));
check('byGroup: outliner 1 done', byGroup.outliner.done === 1 && byGroup.outliner.total === 1);
check('byGroup: workspaces 1 done', byGroup.workspaces.done === 1);
check('byGroup: studio 1 missing', byGroup.studio.missing === 1 && byGroup.studio.total === 1);
check('byGroup: views pctDone=50', byGroup.views.pctDone === 50, `pctDone=${byGroup.views.pctDone}`);

// Group suy ra tu id khi row khong co group.
check('groupForId: 1901 views, 1921 view-modes, 1936 outliner, 1951 workspaces, 1961 studio, 9999 other',
  groupForId(1901) === 'views' && groupForId(1921) === 'view-modes' && groupForId(1936) === 'outliner' &&
  groupForId(1951) === 'workspaces' && groupForId(1961) === 'studio' && groupForId(9999) === 'other');
const inferred = featureMapByGroup([
  { id: 1903, name: 'Front View', status: 'done', module: '', fn: '', note: '' },
  { id: 1975, name: 'Fullscreen Studio', status: 'done', module: '', fn: '', note: '' },
]);
check('byGroup: suy group tu id khi thieu group',
  inferred.views && inferred.views.total === 1 && inferred.studio && inferred.studio.total === 1,
  JSON.stringify(inferred));

// --- byLevel ---
const byLevel = featureMapByLevel(ROWS);
check('byLevel: Level 1 co 5 muc (1901,1902,1909,1938,1951)',
  byLevel['Level 1'] && byLevel['Level 1'].total === 5, JSON.stringify(byLevel['Level 1']));
check('byLevel: Level 1 done=4 missing=1',
  byLevel['Level 1'].done === 4 && byLevel['Level 1'].missing === 1);
check('byLevel: muc khong level -> unassigned (1918,1924,1928,1923,1967 = 5)',
  byLevel.unassigned && byLevel.unassigned.total === 5, JSON.stringify(byLevel.unassigned));

// --- search ---
check('search: "view" khop 6 muc (1901,1902,1909 + 1923/1924 chua "Preview", 1928 "View")',
  featureMapSearch(ROWS, 'view').map((r) => r.id).join(',') === '1901,1902,1909,1924,1928,1923',
  featureMapSearch(ROWS, 'view').map((r) => r.id).join(','));
check('search: khong phan biet hoa/thuong ("ORTHOGRAPHIC")',
  featureMapSearch(ROWS, 'ORTHOGRAPHIC').length === 1 &&
  featureMapSearch(ROWS, 'ORTHOGRAPHIC')[0].id === 1902);
check('search: theo id "1924"', featureMapSearch(ROWS, '1924').length === 1 &&
  featureMapSearch(ROWS, '1924')[0].name === 'Rendered Preview');
check('search: theo module "Rigapro.html" khop 5 muc',
  featureMapSearch(ROWS, 'Rigapro.html').length === 5,
  `n=${featureMapSearch(ROWS, 'Rigapro.html').length}`);
check('search: theo note "localStorage" khop Autosave',
  featureMapSearch(ROWS, 'localStorage').length === 1 &&
  featureMapSearch(ROWS, 'localStorage')[0].id === 1967);
check('search: query rong tra het 10 muc', featureMapSearch(ROWS, '   ').length === 10);
check('search: khong khop tra mang rong', featureMapSearch(ROWS, 'zzz-khong-co').length === 0);
const searchOut = featureMapSearch(ROWS, 'view');
check('search: khong mutate input (ROWS van 10 muc)', ROWS.length === 10 && searchOut.length === 6);

// --- gaps ---
const gaps = featureMapGaps(ROWS);
check('gaps: chi ❌, 5 muc', gaps.length === 5 && gaps.every((r) => r.status === 'missing'),
  gaps.map((r) => r.id).join(','));
check('gaps: uu tien truoc (high: 1918,1924) roi medium (1928), roi low (1909), roi khong gan (1967)',
  gaps.map((r) => r.id).join(',') === '1918,1924,1928,1909,1967',
  gaps.map((r) => `${r.id}:${r.priority || '-'}`).join(','));
check('gaps: khong mutate input (ROWS[3] van la 1918)', ROWS[3].id === 1918);
check('gaps: khong co ❌ -> mang rong',
  featureMapGaps([{ id: 1, name: 'A', status: 'done', module: '', fn: '', note: '' }]).length === 0);

// --- du lieu sai -> throw ---
throws('validate: status sai -> throw', () =>
  featureMapSummary([{ id: 1, name: 'A', status: 'xong', module: '', fn: '', note: '' }]));
throws('validate: thieu name -> throw', () =>
  featureMapSummary([{ id: 1, status: 'done', module: '', fn: '', note: '' }]));
throws('validate: thieu id -> throw', () =>
  featureMapSummary([{ name: 'A', status: 'done', module: '', fn: '', note: '' }]));
throws('validate: rows khong phai mang -> throw', () => featureMapSummary(null));
throws('validate: priority sai -> throw', () =>
  featureMapSummary([{ id: 1, name: 'A', status: 'missing', module: '', fn: '', note: '', priority: 'urgent' }]));
throws('validate: search cung throw khi rows sai', () => featureMapSearch('khong-phai-mang', 'x'));
throws('validate: gaps cung throw khi rows sai', () => featureMapGaps([null]));

console.log(`\nTEST-40-G: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
