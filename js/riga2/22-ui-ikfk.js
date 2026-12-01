// 22-ui-ikfk.js — RIGA 2.0 (nhóm D)
// Panel IK/FK cho riga2. CHỈ tạo DOM khi được gọi — KHÔNG tự gắn vào
// riga2.html, KHÔNG chạy gì ở top-level. Mọi hàm defensive: thiếu document /
// thiếu element / thiếu callback đều no-op an toàn thay vì throw.
// Làm gì: buildIkFkPanel (slider blend 0..1, nút chuyển IK<->FK, nút snap FK
// từ IK, hiển thị target tay/chân đang chọn), updateIkFkPanel.
// Giới hạn thật: panel này chỉ là UI — không tự giải IK/FK, mọi hành động đi
// qua callbacks do caller (module IK 09–10) cung cấp; không có callback thì
// nút bấm không làm gì.

function el(doc, tag, className, text) {
  const n = doc.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
}

function safeCall(fn, ...args) {
  if (typeof fn === 'function') {
    try { fn(...args); } catch { /* callback của caller lỗi: panel không được chết */ }
  }
}

// buildIkFkPanel(document, state, callbacks) => panel element hoặc null.
// state: {ikFkBlend: 0..1, mode: 'IK'|'FK', selectedTarget: 'hand_L'|...,
//   selectedChain: 'arm_L'|...}. callbacks: {onBlend(v), onSwitchIkFk(mode),
//   onSnapFkFromIk()}.
export function buildIkFkPanel(document, state = {}, callbacks = {}) {
  if (!document || typeof document.createElement !== 'function') return null;
  const s = {
    ikFkBlend: clamp01(state.ikFkBlend ?? 0),
    mode: state.mode === 'FK' ? 'FK' : 'IK',
    selectedTarget: state.selectedTarget ?? 'hand_L',
    selectedChain: state.selectedChain ?? '',
  };
  const panel = el(document, 'div', 'riga-ikfk-panel');
  panel.setAttribute?.('data-panel', 'ikfk');

  const title = el(document, 'h3', 'riga-ikfk-title', 'IK / FK');
  panel.appendChild(title);

  const targetLabel = el(document, 'div', 'riga-ikfk-target',
    `Target: ${s.selectedTarget}${s.selectedChain ? ` (${s.selectedChain})` : ''}`);
  panel.appendChild(targetLabel);

  const blendRow = el(document, 'div', 'riga-ikfk-blend-row');
  const blendLabel = el(document, 'label', 'riga-ikfk-blend-label', 'IK/FK blend');
  const slider = el(document, 'input', 'riga-ikfk-slider');
  slider.type = 'range';
  slider.min = '0';
  slider.max = '1';
  slider.step = '0.01';
  slider.value = String(s.ikFkBlend);
  const blendValue = el(document, 'span', 'riga-ikfk-blend-value', s.ikFkBlend.toFixed(2));
  blendRow.appendChild(blendLabel);
  blendRow.appendChild(slider);
  blendRow.appendChild(blendValue);
  panel.appendChild(blendRow);

  const btnRow = el(document, 'div', 'riga-ikfk-btn-row');
  const switchBtn = el(document, 'button', 'riga-ikfk-switch',
    s.mode === 'IK' ? 'Chuyển sang FK' : 'Chuyển sang IK');
  const snapBtn = el(document, 'button', 'riga-ikfk-snap', 'Snap FK từ IK');
  btnRow.appendChild(switchBtn);
  btnRow.appendChild(snapBtn);
  panel.appendChild(btnRow);

  slider.addEventListener?.('input', () => {
    const v = clamp01(parseFloat(slider.value));
    blendValue.textContent = v.toFixed(2);
    safeCall(callbacks.onBlend, v);
  });
  switchBtn.addEventListener?.('click', () => {
    const next = panel._riga.mode === 'IK' ? 'FK' : 'IK';
    safeCall(callbacks.onSwitchIkFk, next);
    updateIkFkPanel(panel, { mode: next });
  });
  snapBtn.addEventListener?.('click', () => {
    safeCall(callbacks.onSnapFkFromIk);
  });

  panel._riga = { slider, blendValue, switchBtn, snapBtn, targetLabel, mode: s.mode };
  return panel;
}

// updateIkFkPanel(panel, state) => void. No-op khi panel null / thiếu refs.
export function updateIkFkPanel(panel, state = {}) {
  if (!panel || !panel._riga) return;
  const r = panel._riga;
  if (state.ikFkBlend != null && r.slider) {
    const v = clamp01(state.ikFkBlend);
    r.slider.value = String(v);
    if (r.blendValue) r.blendValue.textContent = v.toFixed(2);
  }
  if (state.mode === 'IK' || state.mode === 'FK') {
    r.mode = state.mode;
    if (r.switchBtn) r.switchBtn.textContent = state.mode === 'IK' ? 'Chuyển sang FK' : 'Chuyển sang IK';
  }
  if ((state.selectedTarget != null || state.selectedChain != null) && r.targetLabel) {
    const target = state.selectedTarget ?? '';
    const chain = state.selectedChain ? ` (${state.selectedChain})` : '';
    r.targetLabel.textContent = `Target: ${target}${chain}`;
  }
}

function clamp01(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.min(1, Math.max(0, n));
}
