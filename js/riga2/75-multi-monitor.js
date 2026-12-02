// 75-multi-monitor.js — RIGA 2.4 (nhóm G: 1974 Multi-Monitor Layout)
// Layout đa màn hình thật bằng Window Management API + window.open pop-out.
// ES module thuần: không DOM ở top-level, không import three, không fetch,
// không localStorage (CONTRACT cấm localStorage — layout lưu/khôi phục qua
// object thuần do caller tự persist, vd export file JSON / project).
// Không side-effect khi import; mọi hàm node-safe: phần cần trình duyệt trả
// {available:false, reason} rõ ràng.
//
// Luồng thật ở trình duyệt (desktop Chrome/Edge 100+):
//   getScreenDetailsSafe() — navigator.permissions.query({name:
//   'window-management'}) + window.getScreenDetails() -> danh sách màn hình
//   {label, isPrimary, isInternal, availLeft/Top/Width/Height, ...}
//   -> pickScreen(screens, {screenIndex|label}) -> computePopoutFeatures
//   (căn giữa panel trên màn hình đích) -> openPopoutPanel({url, panelId,
//   screen, width, height}) = window.open(url, target, features).
//   serializeLayout(windows) / restoreLayout(layout, openFn) lưu + mở lại
//   toàn bộ cửa sổ pop-out (panel nào, màn hình nào, bounds nào).
//
// Giới hạn thật (đọc trước khi dùng):
// - Window Management API chỉ có trên desktop Chrome/Edge (100+); Firefox /
//   Safari / điện thoại KHÔNG có -> getScreenDetailsSafe() trả available:false
//   + fallback 1 màn hình (window.screen), pop-out vẫn mở được bằng
//   window.open nhưng không chọn được màn hình đích.
// - window.open cần user gesture (click nút) — gọi từ code không có gesture
//   trình duyệt chặn popup (trả null) -> openPopoutPanel() trả available:false
//   với lý do 'popup bị chặn', KHÔNG giả vờ đã mở.
// - Headless Chromium: window.open bị chặn / getScreenDetails không có màn
//   hình thật -> probe ghi SKIP có lý do, không FAIL giả; kiểm thật cần
//   desktop browser có 2 màn hình.
// - Cửa sổ pop-out là cửa sổ trình duyệt riêng (không phải panel trong trang):
//   nội dung panel do caller nạp qua URL (vd Rigapro.html?panel=...); module
//   này chỉ quản lý màn hình + vị trí + vòng đời mở/đóng/lưu layout.

export const SOURCE_75 = 'riga2.4-multi-monitor';
export const LAYOUT_VERSION = 1;

function hasBrowser() {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}
function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

// ---------------------------------------------------------------------------
// Thuần — tính features cho window.open + chọn màn hình + layout
// ---------------------------------------------------------------------------
// screen: {availLeft, availTop, availWidth, availHeight} (hoặc left/top/
// width/height). Căn giữa panel (width×height) trên màn hình đích.
export function computePopoutFeatures(screen, { width = 900, height = 650 } = {}) {
  if (!screen || typeof screen !== 'object') throw new Error('computePopoutFeatures: cần screen object.');
  const left0 = isNum(screen.availLeft) ? screen.availLeft : (screen.left ?? 0);
  const top0 = isNum(screen.availTop) ? screen.availTop : (screen.top ?? 0);
  const availW = isNum(screen.availWidth) ? screen.availWidth : (screen.width ?? 0);
  const availH = isNum(screen.availHeight) ? screen.availHeight : (screen.height ?? 0);
  if (!(availW > 0) || !(availH > 0)) throw new Error('computePopoutFeatures: screen không có kích thước khả dụng.');
  const w = Math.min(width, availW);
  const h = Math.min(height, availH);
  const left = Math.round(left0 + (availW - w) / 2);
  const top = Math.round(top0 + (availH - h) / 2);
  return { left, top, width: w, height: h,
    features: `left=${left},top=${top},width=${w},height=${h},menubar=no,toolbar=no,location=no,status=no` };
}

// Chọn màn hình: ưu tiên label khớp, rồi screenIndex, rồi isPrimary, rồi [0].
export function pickScreen(screens, { screenIndex = null, label = null, preferPrimary = true } = {}) {
  if (!Array.isArray(screens) || screens.length === 0) {
    return { available: false, reason: 'Không có màn hình nào (screens rỗng).' };
  }
  if (label != null) {
    const found = screens.find((s) => s.label === label);
    if (found) return { available: true, screen: found, index: screens.indexOf(found), by: 'label' };
    return { available: false, reason: `Không có màn hình label "${label}" (có: ${screens.map((s) => s.label ?? '?').join(', ')}).` };
  }
  if (screenIndex != null) {
    if (screenIndex < 0 || screenIndex >= screens.length) {
      return { available: false, reason: `screenIndex ${screenIndex} ngoài khoảng (0..${screens.length - 1}).` };
    }
    return { available: true, screen: screens[screenIndex], index: screenIndex, by: 'index' };
  }
  if (preferPrimary) {
    const p = screens.findIndex((s) => s.isPrimary);
    if (p >= 0) return { available: true, screen: screens[p], index: p, by: 'primary' };
  }
  return { available: true, screen: screens[0], index: 0, by: 'first' };
}

// Đánh giá khả năng đa màn hình từ 1 env mô tả (để test thuần + báo cáo).
// env: {hasGetScreenDetails, screenCount, hasWindowOpen, isMobile}
export function isMultiMonitorCapable(env = {}) {
  const api = !!env.hasGetScreenDetails;
  const screens = isNum(env.screenCount) ? env.screenCount : (api ? null : 1);
  const multi = api && isNum(screens) && screens > 1;
  return { capable: multi, api, screens,
    popoutPossible: !!env.hasWindowOpen,
    mobile: !!env.isMobile,
    reason: env.isMobile ? 'Điện thoại không có Window Management API — chỉ pop-out 1 cửa sổ (nếu trình duyệt cho).'
      : !api ? 'Trình duyệt không có window.getScreenDetails — chỉ dùng được window.screen (1 màn hình) + window.open.'
      : multi ? `Có ${screens} màn hình + Window Management API.`
      : `Chỉ có ${screens ?? 1} màn hình (API có nhưng không có màn hình thứ 2).` };
}

// Layout: {version, windows:[{panelId, url, screenLabel, left, top, width, height}]}
export function serializeLayout(windows) {
  if (!Array.isArray(windows)) throw new Error('serializeLayout: cần mảng windows.');
  const list = windows.map((w) => {
    if (!w?.panelId || !w?.url) throw new Error('serializeLayout: mỗi window cần {panelId, url}.');
    return { panelId: String(w.panelId), url: String(w.url),
      screenLabel: w.screenLabel ?? null,
      left: isNum(w.left) ? Math.round(w.left) : null,
      top: isNum(w.top) ? Math.round(w.top) : null,
      width: isNum(w.width) ? Math.round(w.width) : null,
      height: isNum(w.height) ? Math.round(w.height) : null };
  });
  return { version: LAYOUT_VERSION, source: SOURCE_75, windows: list,
    windowCount: list.length, multiMonitor: new Set(list.map((w) => w.screenLabel)).size > 1 };
}
export function validateLayout(layout) {
  if (!layout || typeof layout !== 'object' || layout.version !== LAYOUT_VERSION || !Array.isArray(layout.windows)) {
    return { ok: false, errors: ['Layout không đúng định dạng (cần {version:1, windows:[]}).'] };
  }
  const errors = [];
  layout.windows.forEach((w, i) => {
    if (!w.panelId) errors.push(`windows[${i}]: thiếu panelId`);
    if (!w.url) errors.push(`windows[${i}]: thiếu url`);
  });
  return { ok: errors.length === 0, errors };
}
// Mở lại layout: openFn({panelId, url, features, target}) do caller cấp
// (ở trình duyệt: openFn gọi window.open; ở test: fake ghi lại lời gọi).
// Trả {opened:[panelId], failed:[{panelId, reason}]} — không throw khi 1 cửa sổ lỗi.
export function restoreLayout(layout, openFn) {
  const v = validateLayout(layout);
  if (!v.ok) return { available: false, reason: v.errors.join('; ') };
  if (typeof openFn !== 'function') return { available: false, reason: 'restoreLayout: cần openFn(panel).' };
  const opened = [];
  const failed = [];
  for (const w of layout.windows) {
    try {
      const features = (isNum(w.left) && isNum(w.top) && isNum(w.width) && isNum(w.height))
        ? `left=${w.left},top=${w.top},width=${w.width},height=${w.height},menubar=no,toolbar=no,location=no,status=no`
        : undefined;
      const r = openFn({ panelId: w.panelId, url: w.url, features, target: `riga-panel-${w.panelId}` });
      if (r === null || r === false) failed.push({ panelId: w.panelId, reason: 'openFn trả null/false (popup có thể bị chặn)' });
      else opened.push(w.panelId);
    } catch (e) {
      failed.push({ panelId: w.panelId, reason: e?.message ?? String(e) });
    }
  }
  return { available: failed.length === 0, opened, failed,
    note: 'Mỗi panel mở bằng 1 window.open riêng — cần user gesture, nếu không trình duyệt chặn popup.' };
}

// ---------------------------------------------------------------------------
// Trình duyệt — Window Management API + window.open
// ---------------------------------------------------------------------------
export async function queryWindowManagementPermission() {
  if (!hasBrowser()) return { available: false, reason: 'Cần trình duyệt (navigator.permissions).' };
  try {
    if (!navigator?.permissions?.query) {
      return { available: false, reason: 'navigator.permissions.query không có (trình duyệt cũ / không hỗ trợ).' };
    }
    const status = await navigator.permissions.query({ name: 'window-management' });
    return { available: true, state: status?.state ?? 'unknown',
      note: 'state granted = được chọn màn hình; prompt = trình duyệt sẽ hỏi khi gọi getScreenDetails.' };
  } catch (e) {
    return { available: false, reason: `permissions.query lỗi: ${e?.message ?? String(e)}` };
  }
}

export async function getScreenDetailsSafe({ timeoutMs = 5000 } = {}) {
  if (!hasBrowser()) {
    return { available: false, api: false,
      reason: 'Window Management API cần trình duyệt — trong node trả available:false.' };
  }
  if (typeof window.getScreenDetails !== 'function') {
    // Fallback: 1 màn hình từ window.screen (không chọn được màn hình đích).
    const s = window.screen ?? {};
    return { available: false, api: false,
      reason: 'Trình duyệt không có window.getScreenDetails (cần desktop Chrome/Edge 100+).',
      fallback: { screens: [{ label: 'primary', isPrimary: true, isInternal: true,
        availLeft: s.availLeft ?? 0, availTop: s.availTop ?? 0,
        availWidth: s.availWidth ?? s.width ?? 0, availHeight: s.availHeight ?? s.height ?? 0,
        width: s.width ?? 0, height: s.height ?? 0 }],
        note: 'Fallback 1 màn hình từ window.screen — pop-out vẫn mở được nhưng không chọn màn hình.' } };
  }
  const timeout = new Promise((resolve) => setTimeout(
    () => resolve({ available: false, api: true, reason: `Hết thời gian ${timeoutMs} ms chờ getScreenDetails (có thể user chưa cấp quyền).` }), timeoutMs));
  const load = (async () => {
    try {
      const details = await window.getScreenDetails();
      const screens = (details?.screens ?? []).map((sc) => ({
        label: sc.label ?? '', isPrimary: !!sc.isPrimary, isInternal: !!sc.isInternal,
        left: sc.left, top: sc.top, width: sc.width, height: sc.height,
        availLeft: sc.availLeft, availTop: sc.availTop,
        availWidth: sc.availWidth, availHeight: sc.availHeight,
        devicePixelRatio: sc.devicePixelRatio ?? null }));
      return { available: true, api: true, screens, screenCount: screens.length,
        currentScreen: details?.currentScreen ? { label: details.currentScreen.label ?? '' } : null,
        multiMonitor: screens.length > 1 };
    } catch (e) {
      return { available: false, api: true,
        reason: `getScreenDetails lỗi (có thể user từ chối quyền): ${e?.message ?? String(e)}` };
    }
  })();
  return Promise.race([load, timeout]);
}

// Mở 1 panel ra cửa sổ riêng. url: URL panel (vd Rigapro.html?panel=timeline).
// screen: object màn hình đích (từ getScreenDetailsSafe) hoặc null (= màn hình hiện tại).
// PHẢI gọi từ user gesture (click) — nếu không popup bị chặn -> available:false.
export function openPopoutPanel({ url, panelId = 'panel', screen = null, width = 900, height = 650 } = {}) {
  if (!hasBrowser()) {
    return { available: false, reason: 'window.open cần trình duyệt — trong node trả available:false.' };
  }
  if (!url) return { available: false, reason: 'openPopoutPanel: cần url của panel.' };
  let features;
  let screenLabel = null;
  if (screen) {
    try {
      const f = computePopoutFeatures(screen, { width, height });
      features = f.features; screenLabel = screen.label ?? null;
    } catch (e) {
      return { available: false, reason: `computePopoutFeatures lỗi: ${e?.message ?? String(e)}` };
    }
  } else {
    features = `width=${width},height=${height},menubar=no,toolbar=no,location=no,status=no`;
  }
  const target = `riga-panel-${panelId}`;
  let popup = null;
  try {
    popup = window.open(url, target, features);
  } catch (e) {
    return { available: false, reason: `window.open throw: ${e?.message ?? String(e)}` };
  }
  if (!popup) {
    return { available: false, screenLabel, features,
      reason: 'window.open trả null — popup bị chặn (cần gọi từ user gesture: click nút; kiểm tra icon chặn popup trên thanh địa chỉ).' };
  }
  if (popup.closed) {
    return { available: false, screenLabel, features, reason: 'Cửa sổ pop-out mở rồi đóng ngay (popup bị chặn sau khi mở).' };
  }
  return { available: true, popup, target, screenLabel, features,
    note: 'Pop-out đã mở — đóng bằng popup.close() hoặc để user đóng tay.' };
}

// Tiện ích 1 bước: lấy screens -> chọn -> mở. Trả kết quả từng bước để caller báo rõ lỗi ở bước nào.
export async function openPanelOnScreen({ url, panelId = 'panel', screenIndex = null, label = null, width = 900, height = 650 } = {}) {
  if (!hasBrowser()) return { available: false, reason: 'Cần trình duyệt (window.open + getScreenDetails).' };
  const details = await getScreenDetailsSafe();
  const screens = details.available ? details.screens : (details.fallback?.screens ?? []);
  const picked = pickScreen(screens, { screenIndex, label });
  if (!picked.available) return { available: false, step: 'pickScreen', reason: picked.reason, screens };
  const opened = openPopoutPanel({ url, panelId, screen: picked.screen, width, height });
  return { ...opened, step: opened.available ? 'opened' : 'openPopoutPanel',
    screens, screenCount: screens.length, pickedBy: picked.by,
    apiAvailable: details.available, apiReason: details.available ? null : details.reason };
}

export function multiMonitorStatus() {
  const env = hasBrowser()
    ? { hasGetScreenDetails: typeof window.getScreenDetails === 'function',
      screenCount: null, hasWindowOpen: typeof window.open === 'function',
      isMobile: /Android|iPhone|iPad|Mobi/i.test(navigator?.userAgent ?? '') }
    : { hasGetScreenDetails: false, screenCount: 0, hasWindowOpen: false, isMobile: false };
  return { source: SOURCE_75, ...isMultiMonitorCapable(env), browser: hasBrowser(),
    note: 'Đa màn hình thật cần desktop Chrome/Edge + quyền window-management; điện thoại: không có API này.' };
}
