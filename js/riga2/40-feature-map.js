/**
 * RIGA 2.1 — 40-feature-map.js (nhom G)
 * Trach nhiem: tinh toan thuan tuy tu du lieu ban do tinh nang (feature map)
 * truyen vao qua tham so `rows` — KHONG fetch file, KHONG doc DOM, KHONG
 * import 'three', KHONG side-effect o top-level.
 *
 * Moi row: { id, name, status: 'done'|'partial'|'missing',
 *             module, fn, note, group?, level?, priority? }
 *  - id: so muc (vd 1901) hoac chuoi; name: ten muc.
 *  - status: 'done' = ✅, 'partial' = 🟡, 'missing' = ❌.
 *  - module / fn / note: chuoi mo ta noi trien khai that (co the rong).
 *  - group (tuy chon): nhom muc, vd 'views' | 'view-modes' | 'outliner' |
 *    'workspaces' | 'studio'. Neu khong co, suy ra tu khoang id:
 *    1901-1920 views, 1921-1935 view-modes, 1936-1950 outliner,
 *    1951-1960 workspaces, 1961-1975 studio, ngoai ra 'other'.
 *  - level (tuy chon): 'Level 1' | 'Level 2' | 'Level 3' | 'Level 4'.
 *    Neu khong co, gom vao 'unassigned' — KHONG tu suy dien level vi
 *    ban danh sach goc khong gan level cho tung muc 1901-1975.
 *  - priority (tuy chon): 'high' | 'medium' | 'low'. Neu khong co,
 *    featureMapGaps sap theo id tang dan — KHONG tu gan muc uu tien.
 *
 * Gioi han that:
 * - Moi con so deu tinh tu `rows` truyen vao; module khong chua bat ky
 *   du lieu muc nao, khong biet truoc tong 75 hay ty le nao.
 * - Input khong bi mutate; cac ham tra object/array moi.
 * - Row sai status / thieu id / thieu name -> throw Error ro rang
 *   (de bat loi du lieu ngay luc nap, thay vi dem sai lang le).
 */

export const STATUS = {
  DONE: 'done',
  PARTIAL: 'partial',
  MISSING: 'missing',
};

export const STATUS_LABEL = {
  done: '✅',
  partial: '🟡',
  missing: '❌',
};

const VALID_STATUS = new Set(['done', 'partial', 'missing']);

// Thu tu uu tien cho gaps: high truoc, roi medium, low, roi khong gan.
const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };

function assertRows(rows) {
  if (!Array.isArray(rows)) {
    throw new Error('feature-map: rows phai la mot mang');
  }
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (r === null || typeof r !== 'object' || Array.isArray(r)) {
      throw new Error(`feature-map: rows[${i}] phai la object`);
    }
    if (r.id === undefined || r.id === null || r.id === '') {
      throw new Error(`feature-map: rows[${i}] thieu id`);
    }
    if (typeof r.name !== 'string' || r.name === '') {
      throw new Error(`feature-map: rows[${i}] (id ${String(r.id)}) thieu name`);
    }
    if (!VALID_STATUS.has(r.status)) {
      throw new Error(
        `feature-map: rows[${i}] (id ${String(r.id)}) status khong hop le: ${String(r.status)} (chi nhan 'done' | 'partial' | 'missing')`,
      );
    }
    if (r.priority !== undefined && r.priority !== null && !(r.priority in PRIORITY_RANK)) {
      throw new Error(
        `feature-map: rows[${i}] (id ${String(r.id)}) priority khong hop le: ${String(r.priority)} (chi nhan 'high' | 'medium' | 'low')`,
      );
    }
  }
  return rows;
}

function emptyCounts() {
  return { total: 0, done: 0, partial: 0, missing: 0 };
}

function countRows(rows) {
  const c = emptyCounts();
  c.total = rows.length;
  for (const r of rows) {
    if (r.status === 'done') c.done++;
    else if (r.status === 'partial') c.partial++;
    else c.missing++;
  }
  return c;
}

function pct(n, total) {
  if (total <= 0) return 0;
  return Math.round((n / total) * 1000) / 10;
}

function withPct(c) {
  return {
    ...c,
    pctDone: pct(c.done, c.total),
    pctPartial: pct(c.partial, c.total),
    pctMissing: pct(c.missing, c.total),
    // % hoan thanh neu tinh ca muc mot phan (done + partial).
    pctDoneOrPartial: pct(c.done + c.partial, c.total),
  };
}

/** Nhom mac dinh theo khoang id (chi dung khi row khong co `group`). */
export function groupForId(id) {
  const n = typeof id === 'number' ? id : Number(id);
  if (!Number.isFinite(n)) return 'other';
  if (n >= 1901 && n <= 1920) return 'views';
  if (n >= 1921 && n <= 1935) return 'view-modes';
  if (n >= 1936 && n <= 1950) return 'outliner';
  if (n >= 1951 && n <= 1960) return 'workspaces';
  if (n >= 1961 && n <= 1975) return 'studio';
  return 'other';
}

/**
 * Tong hop toan bo rows: so luong + % theo tung trang thai.
 * Tra { total, done, partial, missing,
 *       pctDone, pctPartial, pctMissing, pctDoneOrPartial }.
 */
export function featureMapSummary(rows) {
  assertRows(rows);
  return withPct(countRows(rows));
}

/**
 * Tong hop theo tung nhom (row.group neu co, khong thi groupForId(id)).
 * Tra { [group]: { total, done, partial, missing,
 *                  pctDone, pctPartial, pctMissing, pctDoneOrPartial } }.
 */
export function featureMapByGroup(rows) {
  assertRows(rows);
  const groups = {};
  for (const r of rows) {
    const g = typeof r.group === 'string' && r.group !== '' ? r.group : groupForId(r.id);
    if (!groups[g]) groups[g] = [];
    groups[g].push(r);
  }
  const out = {};
  for (const [g, list] of Object.entries(groups)) out[g] = withPct(countRows(list));
  return out;
}

/**
 * Tong hop theo tung level (row.level neu co, khong thi 'unassigned').
 * Tra { [level]: { total, done, partial, missing,
 *                  pctDone, pctPartial, pctMissing, pctDoneOrPartial } }.
 */
export function featureMapByLevel(rows) {
  assertRows(rows);
  const levels = {};
  for (const r of rows) {
    const lv = typeof r.level === 'string' && r.level !== '' ? r.level : 'unassigned';
    if (!levels[lv]) levels[lv] = [];
    levels[lv].push(r);
  }
  const out = {};
  for (const [lv, list] of Object.entries(levels)) out[lv] = withPct(countRows(list));
  return out;
}

function normText(v) {
  return String(v ?? '').toLowerCase();
}

/**
 * Tim muc: khop khong phan biet hoa/thuong tren id, name, module, fn, note.
 * Query rong / chi khoang trang -> tra ban sao toan bo rows.
 * Tra mang row moi (khong mutate input).
 */
export function featureMapSearch(rows, query) {
  assertRows(rows);
  const q = String(query ?? '').trim().toLowerCase();
  if (q === '') return [...rows];
  return rows.filter((r) =>
    normText(r.id).includes(q) ||
    normText(r.name).includes(q) ||
    normText(r.module).includes(q) ||
    normText(r.fn).includes(q) ||
    normText(r.note).includes(q),
  );
}

/**
 * Danh sach cac muc ❌ (missing), sap theo uu tien (high -> medium -> low ->
 * khong gan), roi theo id tang dan (id so truoc chuoi).
 * Tra mang row moi (khong mutate input).
 */
export function featureMapGaps(rows) {
  assertRows(rows);
  const gaps = rows.filter((r) => r.status === 'missing');
  const rankOf = (r) =>
    r.priority !== undefined && r.priority !== null ? PRIORITY_RANK[r.priority] : 3;
  const idKey = (r) => {
    const n = typeof r.id === 'number' ? r.id : Number(r.id);
    return Number.isFinite(n) ? [0, n, ''] : [1, 0, String(r.id)];
  };
  return [...gaps].sort((a, b) => {
    const dr = rankOf(a) - rankOf(b);
    if (dr !== 0) return dr;
    const ka = idKey(a);
    const kb = idKey(b);
    if (ka[0] !== kb[0]) return ka[0] - kb[0];
    if (ka[1] !== kb[1]) return ka[1] - kb[1];
    return ka[2] < kb[2] ? -1 : ka[2] > kb[2] ? 1 : 0;
  });
}
