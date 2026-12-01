// 23-ui-profiles.js — RIGA 2.0 (nhóm D)
// Panel chọn body plan + clip cho riga2. CHỈ tạo DOM khi được gọi — KHÔNG tự
// gắn vào riga2.html, KHÔNG chạy gì ở top-level. Mọi hàm defensive: thiếu
// document / thiếu element / thiếu callback đều no-op an toàn thay vì throw.
// Làm gì: buildProfilePanel (chọn body plan, chọn clip theo plan, nút phát/
// dừng, hiển thị bone count / height / clips), buildClipList, updateProfilePanel.
// Giới hạn thật: panel chỉ là UI — không tự phát animation hay load profile;
// mọi hành động đi qua callbacks do caller cung cấp; không có callback thì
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

// Chuẩn hoá profiles: nhận array [{id,label,kind,heightM,bones|boneCount,clips}]
// hoặc object map {id: profile}.
export function normalizeProfiles(profiles) {
  if (Array.isArray(profiles)) return profiles.filter(Boolean);
  if (profiles && typeof profiles === 'object') {
    return Object.entries(profiles).map(([id, p]) => ({ id, ...(p ?? {}) }));
  }
  return [];
}

function boneCountOf(p) {
  if (typeof p.boneCount === 'number') return p.boneCount;
  if (Array.isArray(p.bones)) return p.bones.length;
  return 0;
}

function clipsOf(p) {
  if (Array.isArray(p.clips)) return p.clips;
  return [];
}

function fillSelect(doc, select, items, selectedValue) {
  if (!select) return;
  select.innerHTML = '';
  for (const item of items) {
    const opt = doc?.createElement ? doc.createElement('option') : null;
    if (!opt) continue;
    opt.value = item.value;
    opt.textContent = item.label;
    if (item.value === selectedValue) opt.selected = true;
    select.appendChild(opt);
  }
  if (selectedValue != null) select.value = selectedValue;
}

function refreshClipSelect(panel, profile) {
  const r = panel._riga;
  const clips = clipsOf(profile ?? {});
  fillSelect(r.doc, r.clipSelect, clips.map((c) => ({ value: c, label: c })), r.currentClip ?? clips[0]);
  if (r.clipSelect) r.clipSelect.value = r.currentClip ?? clips[0] ?? '';
}

// buildProfilePanel(document, profiles, callbacks) => panel element hoặc null.
// callbacks: {onSelectPlan(id), onSelectClip(name), onPlay(), onStop()}.
export function buildProfilePanel(document, profiles, callbacks = {}) {
  if (!document || typeof document.createElement !== 'function') return null;
  const list = normalizeProfiles(profiles);
  const panel = el(document, 'div', 'riga-profile-panel');
  panel.setAttribute?.('data-panel', 'profile');
  panel.appendChild(el(document, 'h3', 'riga-profile-title', 'Body plan'));

  const planSelect = el(document, 'select', 'riga-profile-plan');
  const clipSelect = el(document, 'select', 'riga-profile-clip');
  panel.appendChild(planSelect);
  panel.appendChild(clipSelect);

  const btnRow = el(document, 'div', 'riga-profile-btn-row');
  const playBtn = el(document, 'button', 'riga-profile-play', 'Phát');
  const stopBtn = el(document, 'button', 'riga-profile-stop', 'Dừng');
  btnRow.appendChild(playBtn);
  btnRow.appendChild(stopBtn);
  panel.appendChild(btnRow);

  const info = el(document, 'div', 'riga-profile-info', 'Chưa chọn body plan.');
  panel.appendChild(info);

  panel._riga = {
    doc: document,
    planSelect, clipSelect, playBtn, stopBtn, info,
    profiles: list, currentPlan: null, currentClip: null, playing: false,
  };

  fillSelect(document, planSelect, list.map((p) => ({
    value: p.id, label: `${p.label ?? p.id} (${p.kind ?? '?'})`,
  })), list[0]?.id);

  const applyPlan = (id) => {
    const profile = list.find((p) => p.id === id) ?? list[0] ?? null;
    panel._riga.currentPlan = profile?.id ?? null;
    panel._riga.currentClip = clipsOf(profile ?? {})[0] ?? null;
    refreshClipSelect(panel, profile);
    updateProfilePanel(panel, {});
  };

  planSelect.addEventListener?.('change', () => {
    applyPlan(planSelect.value);
    safeCall(callbacks.onSelectPlan, panel._riga.currentPlan);
  });
  clipSelect.addEventListener?.('change', () => {
    panel._riga.currentClip = clipSelect.value;
    safeCall(callbacks.onSelectClip, clipSelect.value);
  });
  playBtn.addEventListener?.('click', () => {
    safeCall(callbacks.onPlay, panel._riga.currentClip);
    updateProfilePanel(panel, { playing: true });
  });
  stopBtn.addEventListener?.('click', () => {
    safeCall(callbacks.onStop);
    updateProfilePanel(panel, { playing: false });
  });

  if (list.length) applyPlan(list[0].id);
  return panel;
}

// buildClipList(document, clips, onSelect) => <ul> element hoặc null.
// clips: array tên clip (string) hoặc [{name}]. Click một mục gọi onSelect(name, index).
export function buildClipList(document, clips, onSelect) {
  if (!document || typeof document.createElement !== 'function') return null;
  const ul = el(document, 'ul', 'riga-clip-list');
  const names = (clips ?? []).map((c) => (typeof c === 'string' ? c : c?.name)).filter(Boolean);
  names.forEach((name, index) => {
    const li = el(document, 'li', 'riga-clip-item');
    const btn = el(document, 'button', 'riga-clip-btn', name);
    btn.addEventListener?.('click', () => safeCall(onSelect, name, index));
    li.appendChild(btn);
    ul.appendChild(li);
  });
  return ul;
}

// updateProfilePanel(panel, state) => void. No-op khi panel null / thiếu refs.
// state: {profileId, clipName, playing, boneCount, heightM, clips}.
export function updateProfilePanel(panel, state = {}) {
  if (!panel || !panel._riga) return;
  const r = panel._riga;
  if (state.profileId != null && r.planSelect) {
    r.currentPlan = state.profileId;
    r.planSelect.value = state.profileId;
    const profile = r.profiles.find((p) => p.id === state.profileId);
    if (profile) refreshClipSelect(panel, profile);
  }
  if (state.clipName != null && r.clipSelect) {
    r.currentClip = state.clipName;
    r.clipSelect.value = state.clipName;
  }
  if (state.playing != null) {
    r.playing = !!state.playing;
    if (r.playBtn) r.playBtn.textContent = r.playing ? 'Đang phát…' : 'Phát';
  }
  const profile = r.profiles.find((p) => p.id === r.currentPlan);
  if (r.info && profile) {
    const bones = state.boneCount ?? boneCountOf(profile);
    const height = state.heightM ?? profile.heightM;
    const clips = state.clips ?? clipsOf(profile);
    const heightTxt = (typeof height === 'number') ? `${height.toFixed(2)} m` : '—';
    r.info.textContent =
      `${profile.label ?? profile.id} · ${bones} xương · cao ${heightTxt} · ` +
      `${clips.length} clip: ${clips.join(', ') || '—'}`;
  }
}
