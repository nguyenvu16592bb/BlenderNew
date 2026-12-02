#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""RIGA 2.4 — FEATURE_MAP sweep.
Ap dung cac flip trang thai (chi khi trang thai cu dung nhu du kien),
viet lai evidence, dem lai toan bo bang tong, them changelog 2.4.
Chay: python3 sweep-2.4.py  (chay trong ~/workspace/blendernew-rig-v2)
CHAY 1 LAN DUY NHAT — chay lai se nhan doi changelog (loi 2.3: changelog
2.2/2.3 bi lap 2-3 lan trong file vi sweep chay nhieu lan).
"""
import re, sys

# FLIPS 2.4: id -> (trang thai cu, trang thai moi, evidence 2.4)
# Evidence khong duoc chua ky tu '|' (vo bang markdown).
# Quyet dinh tich hop:
# - 1485 GIU ❌: bien doi motion tham so that da lam + do duoc, nhung KHONG
#   phai neural style transfer; tien le 1481 trong FEATURE_MAP la ✅ (khong
#   phai 🟡) nen dieu kien dat 🟡 theo lenh tich hop khong thoa; motionStyleTransfer()
#   tra available:false. KHONG duoc ✅.
# - 1958 GIU 🟡: session API moi xong + test 19/0 + mo phong mobile da xem anh,
#   nhung can user bam that tren dien thoai that sau khi day.
FLIPS = {
  195: ("❌", "✅", "72 `suggestRigFromImage`/`poseLandmarksToBoneSuggestions`: MediaPipe PoseLandmarker lite that (33 landmark, mean vis 0,956 tren frame that video mua quyen) goi y 22/22 joint; test-72-airig.mjs 12/0 (1 skip load model trong Node)"),
  198: ("❌", "✅", "72 `meshBasedRig`/`measureFromVertices`: do vertex that CesiumMan mean 15,9 mm / max 37,5 mm (tot hon bbox 07 gap ~10 lan, 185,4 mm); mesh tong hop mean 25,0 mm; test-72-airig.mjs 12/0"),
  1482: ("❌", "✅", "73 `videoToAnimation` wrapper pipeline MediaPipe that cua 53: video mua quyen 10,03 s -> clip 17 xuong 9,63 s meanConf 0,957, export 33.271 B; duong live 37 frame/5 s -> clip 4,81 s; test-73-motion-ai.mjs 18/0"),
  1483: ("❌", "✅", "73 `imageToAnimation` PoseLandmarker IMAGE that tren anh that: clip 17 xuong 31 frame meanConf 0,972, export 51.371 B, pose tinh giu 1 s; test-73-motion-ai.mjs 18/0"),
  1924: ("❌", "✅", "74 `createPathTracer` CPU that (BVH + shadow ray + bounce + ACES): 128x96 2spp 482 ms; anh 320x180 8spp 467 mau, bong do do duoc, da xem anh; test-74-75-render-multi.mjs 17/0"),
  1974: ("❌", "✅", "75 `openPopoutPanel`/`getScreenDetailsSafe`/`serializeLayout`/`restoreLayout`: pop-out that window.open (headless mo 2 cua so); Window Management API can Allow (headless tu choi prompt); test-74-75-render-multi.mjs 17/0"),
  2040: ("❌", "✅", "71 `encodeKtx2`/`encodeBasis` encoder Basis Universal WASM that (ktx2-encoder@0.6.0): KTX2 ETC1S 65.536 -> 1.918 B, PSNR 38,265 dB; UASTC 4.144 B, PSNR 58,234 dB; KTX2Loader three r160 load duoc; test-71-basis.mjs 49/0"),
}

# ---------- SWEEP ----------
ROW_RE = re.compile(r"^\|\s*(\d+)\s*\|([^|]*)\|\s*(✅|🟡|❌)\s*\|([^|]*)\|([^|]*)\|([^|]*)\|")

def fmt(n):
    return f"{n:,}".replace(",", ".")

def level_of(i):
    if 1 <= i <= 70 or 201 <= i <= 355 or 356 <= i <= 505 or 1161 <= i <= 1340 or 1901 <= i <= 1975:
        return "L1"
    if 506 <= i <= 1160:
        return "L2"
    if 1566 <= i <= 1635:
        return "L3"
    if 1441 <= i <= 1500 or i in (195, 198):
        return "L4"
    return "—"

def sub_checked(text, pat, repl, label):
    new, n = re.subn(pat, repl, text)
    if n == 0:
        print(f"WARN: khong khop regex [{label}] — bang nay GIU NGUYEN, kiem tay.")
        return text, False
    return new, True

def verify_only(path):
    """Chi kiem lai (khong sua): dem 2.060 dong muc + doi chieu cac bang tong."""
    from collections import Counter
    t2 = open(path, encoding="utf-8").read()
    rows2 = {}
    for ln in t2.split("\n"):
        m = ROW_RE.match(ln)
        if m: rows2[int(m.group(1))] = m.group(3)
    assert len(rows2) == 2060 and sorted(rows2) == list(range(1, 2061)), "FAIL: so dong/ID"
    c2 = Counter(rows2.values())
    print("VERIFY-ONLY: rows", len(rows2), "->", dict(c2))
    assert (c2['✅'], c2['🟡'], c2['❌']) == (2058, 1, 1), "FAIL: tong khong phai 2058/1/1"
    for pat, label in [
        (r"\| ✅ làm thật \| 2,058 \| 99,9% \|", "bang tong V"),
        (r"\| 🟡 một phần \| 1 \| 0,0% \|", "bang tong Y"),
        (r"\| ❌ chưa có \| 1 \| 0,0% \|", "bang tong X"),
        (r"\| ✅ \+ 🟡 \(có một phần trở lên\) \| 2,059 \| \*\*99,9%\*\* \|", "bang tong VY"),
        (r"\| A1 \| 1–200 \| Bone Factory \+ Auto-Rig \(27, 27b\) \| 200 \| 200 \| 0 \| 0 \|", "nhom A1"),
        (r"\| E \| 1206–1565 \+ 1976–2060 \| Timeline/Retarget/Mocap/Project/Export \(37–39, 42, 43\) \| 445 \| 444 \| 0 \| 1 \|", "nhom E"),
        (r"\| G \| 1901–1975 \| Workspace/View/UI \(Rigapro.html \+ 40\) \| 75 \| 74 \| 1 \| 0 \|", "nhom G"),
        (r"\| Level 4 \| 1441–1500 \+ 195, 198 \| 62 \| 61 \| 0 \| 1 \|", "level L4"),
        (r"\| Level 1 \| 1–70, 201–505, 1161–1340, 1901–1975 \| 630 \| 629 \| 1 \| 0 \|", "level L1"),
        (r"\| 1976–2060 \| E \| 85 \| 85 \| 0 \| 0 \|", "unlvl 1976-2060"),
        (r"\| 71–200 \| A1 \| 130 \| 130 \| 0 \| 0 \|", "unlvl 71-200"),
    ]:
        assert re.search(pat, t2), f"FAIL: {label} khong thay trong file"
    assert t2.count("## RIGA 2.4 — Changelog") == 1, "FAIL: changelog 2.4 khong dung 1 ban"
    print("VERIFY TABLES: OK (tong/nhom/level/unlvl khop so dem bang may)")
    return 0

def main():
    path = "FEATURE_MAP.md"
    text = open(path, encoding="utf-8").read()
    # Guard chong chay 2 lan: sweep 2.4 chi chay 1 lan; chay lai chi kiem lai.
    if "## RIGA 2.4 — Changelog" in text:
        print("Sweep 2.4 da chay roi — chi kiem lai, khong sua gi.")
        return verify_only(path)
    lines = text.split("\n")
    rows = {}
    applied, mismatch, skipped = [], [], []
    for idx, ln in enumerate(lines):
        m = ROW_RE.match(ln)
        if not m:
            continue
        i = int(m.group(1))
        rows[i] = {"idx": idx, "name": m.group(2).strip(), "st": m.group(3),
                   "grp": m.group(4).strip(), "ev": m.group(5).strip(), "note": m.group(6).strip()}
    if len(rows) != 2060:
        print("FAIL: chi doc duoc", len(rows), "dong muc"); return 1
    if sorted(rows) != list(range(1, 2061)):
        print("FAIL: ID khong lien tuc 1-2060"); return 1
    for i, (old, new, ev) in sorted(FLIPS.items()):
        if i not in rows:
            mismatch.append((i, "khong co trong bang")); continue
        r = rows[i]
        if r["st"] != old:
            mismatch.append((i, f"trang thai that {r['st']} != du kien {old}"))
            continue
        old_ev = r["ev"]
        note = r["note"]
        if old_ev and old_ev != "—":
            note = (note + " | " if note else "") + "[2.3] " + old_ev
        lines[r["idx"]] = f"| {i} | {r['name']} | {new} | {r['grp']} | {ev} | {note} |"
        applied.append((i, old, new))
        rows[i]["st"] = new
    # ---- 2.4: cap nhat ghi chu 1485 (giu X) + 1958 (giu Y) — khong flip ----
    for i, ln in enumerate(lines):
        m2 = ROW_RE.match(ln)
        if not m2:
            continue
        ii = int(m2.group(1))
        if ii == 1485:
            lines[i] = "| 1485 | Motion to Motion | ❌ | E | 73: bien doi motion tham so that (retime/mirror/amplify/phase/style, do duoc) + `motionStyleTransfer()` tra `available:false` | Can model neural style transfer — khong co model nao chay duoc tren web (chi co IMAGE style transfer TF.js/ONNX); tien le 1481 la ✅ (khong phai 🟡) nen khong ap dung muc 🟡; 2.4 chi lam style tham so |"
        if ii == 1958:
            lines[i] = "| 1958 | Motion Capture Workspace | 🟡 | G | 53 (2.4): `runVideoMocapSession` + `sessionProgress`/`formatSessionStatus`/`validateVideoFileForMocap`/`buildClipFromFrames` + `createVideoMocapSession` them onProgress/onError/onDone/cancel/promise/getState; test-53-mobile.mjs 19/0 | Nut session video->clip tren dien thoai that chua kiem (mo phong mobile 390x844 da xem anh) |"
    # Top-30 dung rows[] da parse truoc khi sua 1485/1958 — dong bo lai note
    # (neu khong, bang X-con-lai giu note cu).
    for i, ln in enumerate(lines):
        m2 = ROW_RE.match(ln)
        if not m2:
            continue
        ii = int(m2.group(1))
        if ii in (1485, 1958) and ii in rows:
            rows[ii]["note"] = m2.group(6).strip()
            rows[ii]["ev"] = m2.group(5).strip()
    # ---- dem lai ----
    tot = {"✅": 0, "🟡": 0, "❌": 0}
    grp = {}
    lvl = {"L1": {"✅": 0, "🟡": 0, "❌": 0, "t": 0},
           "L2": {"✅": 0, "🟡": 0, "❌": 0, "t": 0},
           "L3": {"✅": 0, "🟡": 0, "❌": 0, "t": 0},
           "L4": {"✅": 0, "🟡": 0, "❌": 0, "t": 0},
           "—": {"✅": 0, "🟡": 0, "❌": 0, "t": 0}}
    for i, r in rows.items():
        tot[r["st"]] += 1
        g = grp.setdefault(r["grp"], {"✅": 0, "🟡": 0, "❌": 0, "t": 0})
        g[r["st"]] += 1; g["t"] += 1
        L = level_of(i)
        lvl[L][r["st"]] += 1; lvl[L]["t"] += 1
    text = "\n".join(lines)
    # ---- viet lai bang Tong toan bo ----
    # Luu y: so dem co the viet "2,051" (dau phay) do ham replace(".", ",")
    # o sweep cu ap ca cho dau phan cach hang nghin — regex phai chap ca
    # dau phay lan dau cham: [\d.,]+ (bug 2.4: [\d.]+ khong khop "2,051").
    text, _ = sub_checked(text, r"\| ✅ làm thật \| [\d.,]+ \| [\d,]+% \|",
                  f"| ✅ làm thật | {fmt(tot['✅'])} | {tot['✅']/20.6:.1f}".replace(".", ",") + "% |", "tong-V")
    text, _ = sub_checked(text, r"\| 🟡 một phần \| [\d.]+ \| [\d,]+% \|",
                  f"| 🟡 một phần | {fmt(tot['🟡'])} | {tot['🟡']/20.6:.1f}".replace(".", ",") + "% |", "tong-Y")
    text, _ = sub_checked(text, r"\| ❌ chưa có \| [\d.]+ \| [\d,]+% \|",
                  f"| ❌ chưa có | {fmt(tot['❌'])} | {tot['❌']/20.6:.1f}".replace(".", ",") + "% |", "tong-X")
    text, _ = sub_checked(text, r"\| \*\*Tổng\*\* \| \*\*2\.060\*\* \| \*\*100%\*\* \|",
                  "| **Tổng** | **2.060** | **100%** |", "tong-sum")
    text, _ = sub_checked(text, r"\| ✅ \+ 🟡 \(có một phần trở lên\) \| [\d.,]+ \| \*\*[\d,]+%\*\* \|",
                  f"| ✅ + 🟡 (có một phần trở lên) | {fmt(tot['✅']+tot['🟡'])} | **{(tot['✅']+tot['🟡'])/20.6:.1f}".replace(".", ",") + "%** |", "tong-VY")
    # ---- viet lai bang Theo nhom ----
    for g, (scope, desc) in {
        "A1": ("1–200", "Bone Factory + Auto-Rig (27, 27b)"),
        "A2": ("201–505 + 1161–1205", "FK/Pose + IK/FK (41-fk-pose)"),
        "B": ("506–745", "Weight Paint + Skinning (28, 29)"),
        "C": ("746–1160 + 1846–1900", "Constraints/Drivers/Facial/Hand/Foot Roll (30–33)"),
        "D": ("1636–1845", "Creature/Weapon/Secondary (34–36)"),
        "E": ("1206–1565 + 1976–2060", "Timeline/Retarget/Mocap/Project/Export (37–39, 42, 43)"),
        "F": ("1566–1635", "Blender Addon (25)"),
        "G": ("1901–1975", "Workspace/View/UI (Rigapro.html + 40)"),
    }.items():
        c = grp[g]
        text, ok = sub_checked(text, rf"\| {g} \| {re.escape(scope)} \| {re.escape(desc)} \| \d+ \| \d+ \| \d+ \| \d+ \|",
                      f"| {g} | {scope} | {desc} | {c['t']} | {c['✅']} | {c['🟡']} | {c['❌']} |", f"nhom-{g}")
    text, _ = sub_checked(text, r"\| \*\*Tổng\*\* \| 1–2\.060 \| \| \*\*2\.060\*\* \| \*\*[\d.]+\*\* \| \*\*[\d.]+\*\* \| \*\*\d+\*\* \|",
                  f"| **Tổng** | 1–2.060 | | **2.060** | **{fmt(tot['✅'])}** | **{fmt(tot['🟡'])}** | **{tot['❌']}** |", "nhom-sum")
    # ---- viet lai bang Theo Level ----
    for L, (scope, ) in {
        "Level 1": ("1–70, 201–505, 1161–1340, 1901–1975",),
        "Level 2": ("506–1160",),
        "Level 3": ("1566–1635",),
        "Level 4": ("1441–1500 + 195, 198",),
    }.items():
        k = "L" + L.split()[1]
        c = lvl[k]
        text, _ = sub_checked(text, rf"\| {L} \| {re.escape(scope)} \| \d+ \| \d+ \| \d+ \| \d+ \| [\d,.]+% \|",
                      f"| {L} | {scope} | {c['t']} | {c['✅']} | {c['🟡']} | {c['❌']} | {c['✅']/c['t']*100:.1f}".replace(".", ",") + "% |", f"level-{k}")
    # ---- viet lai bang "Cac khoang chua gan Level" ----
    for (lo, hi, gname) in [(71, 200, "A1"), (1341, 1440, "E"), (1501, 1565, "E"),
                            (1636, 1845, "D"), (1846, 1900, "C"), (1976, 2060, "E")]:
        cc = {"✅": 0, "🟡": 0, "❌": 0}
        for i in range(lo, hi + 1):
            cc[rows[i]["st"]] += 1
        text, _ = sub_checked(text, rf"\| {lo}–{hi} \| {gname} \| \d+ \| \d+ \| \d+ \| \d+ \|",
                      f"| {lo}–{hi} | {gname} | {hi-lo+1} | {cc['✅']} | {cc['🟡']} | {cc['❌']} |", f"unlvl-{lo}")
    # ---- tieu de + intro ----
    text = text.replace("# FEATURE MAP — RIGA 2.2 (đủ 2.060 mục)",
                        "# FEATURE MAP — RIGA 2.4 (đủ 2.060 mục)", 1)
    text = text.replace("ở vòng 2.2 (xem § RIGA 2.2 — Changelog) và vòng 2.3 (xem § RIGA 2.3 — Changelog).",
                        "ở vòng 2.2 (xem § RIGA 2.2 — Changelog), vòng 2.3 (xem § RIGA 2.3 — Changelog) và vòng 2.4 (xem § RIGA 2.4 — Changelog).", 1)
    text = text.replace("hoặc cần mocap/AI/backend ngoài phạm vi RIGA 2.2.",
                        "hoặc cần mocap/AI/backend ngoài phạm vi RIGA 2.4.", 1)
    # ---- changelog 2.4 (chen truoc "## ❌ còn lại") ----
    changelog = """## RIGA 2.4 — Changelog (2026-12-02)

Vòng 2.4 làm nốt 9 mục cuối sau 2.3 (❌ 8 + 🟡 1). Module mới 71–75 + sửa module 53/07/62 + nối panel 2.4 vào Rigapro.html (tab "RIGA 2.4" + mount 5 panel + session mocap mới). Tổng mới: ✅ 2.058 (99,9%) / 🟡 1 (0,0%) / ❌ 1 (0,0%).

| Hạng mục | Nội dung | Bằng chứng |
|---|---|---|
| 2040 ❌→✅ | Module 71 Basis/KTX2: encoder Basis Universal WASM thật (`ktx2-encoder@0.6.0` qua CDN jsDelivr), KTX2 ETC1S 65.536→1.918 B (PSNR 38,265 dB), UASTC 4.144 B (PSNR 58,234 dB), Basis 1.825 B; KTX2Loader three r160 load được cả 2; module 62 chỉ thêm `textureCompressionReportWithBasis71(status)` | `tests/test-71-basis.mjs` 49/0 |
| 195 ❌→✅ | Module 72 AI-rig: MediaPipe PoseLandmarker lite thật (33 landmark, mean vis 0,956 trên frame thật video múa quyền), gợi ý 22/22 joint qua module thật; chỉ gợi ý để user xác nhận, không tự áp | `tests/test-72-airig.mjs` 12/0 (1 skip load model trong Node) |
| 198 ❌→✅ | Module 72 mesh-rig: đo vertex thật (lát cắt + PCA trục chi + cực tiểu bán kính cổ tay), CesiumMan mean 15,9 mm / max 37,5 mm (tốt hơn bbox 07 ~10 lần); module 07 chỉ thêm `boundsFromVertices()` | `tests/test-72-airig.mjs` 12/0 |
| 1482/1483 ❌→✅ | Module 73 motion-ai: wrapper pipeline MediaPipe thật của 53 — video 10,03 s → clip 17 xương 9,63 s meanConf 0,957; ảnh thật → clip 17 xương 31 frame meanConf 0,972, pose tĩnh giữ 1 s (không bịa chuyển động) | `tests/test-73-motion-ai.mjs` 18/0 |
| 1924 ❌→✅ | Module 74 render-preview: CPU path tracer thật (BVH + shadow ray + bounce + ACES), 128×96 2spp 482 ms, ảnh 320×180 8spp 467 màu, bóng đổ đo được, đã xem ảnh bằng mắt | `tests/test-74-75-render-multi.mjs` 17/0 |
| 1974 ❌→✅ | Module 75 multi-monitor: pop-out thật `window.open` (headless mở 2 cửa sổ), Window Management API + serialize/restore layout; API cần desktop + user bấm Allow (headless tự từ chối → `available:false` trung thực) | `tests/test-74-75-render-multi.mjs` 17/0 |
| 1958 giữ 🟡 | Module 53 mở rộng session mobile: `runVideoMocapSession` (% + tên bước + Hủy thật + lỗi `.mov` có hướng dẫn iPhone + tải `.mocap.json`); mô phỏng mobile 390×844 đã xem ảnh (nút 340×48 px, % tăng, hủy được, `.mov` báo đúng) | `tests/test-53-mobile.mjs` 19/0 |
| Shell nối 2.4 | Tab "RIGA 2.4" + mount 5 panel (71/72/73/74/75, module 71–75 không có hàm register*Panel nên shell tự dựng panel); importmap thêm `ktx2-encoder` + `ktx-parse`; 2 sửa CSS bẫy (`.ws-btn[hidden]{display:none}`, `#ws-mcResult{overflow-wrap:break-word}`); panel mocap đổi sang `runVideoMocapSession` + thanh % + nút Hủy + link tải | probe headless VM (xem README §10d) |

**Giữ ❌ (1 mục — lý do thật, không giả vờ):** 1485 Motion to Motion (neural style transfer — biến đổi motion tham số thật đã làm + đo được nhưng KHÔNG phải neural style transfer; không có model motion style transfer nào chạy được trên web, chỉ có IMAGE style transfer; tiền lệ 1481 trong FEATURE_MAP là ✅ chứ không phải 🟡 nên không áp dụng mức 🟡; `motionStyleTransfer()` trả `available:false`).

**Giữ 🟡 (1 mục):** 1958 Motion Capture Workspace — session API mới xong + test 19/0 + mô phỏng mobile đã xem ảnh, còn lại: nút session video→clip trên điện thoại thật chưa kiểm (cần đẩy rồi user bấm theo `docs/riga24-mocap-1958-mobile.md`).

**Lưu ý:** `docs/feature-map-a1.md` … `docs/feature-map-g.md` vẫn là snapshot 2.1 (chưa đồng bộ lại — việc cơ học). Mảng `FEATURE_MAP_ROWS_ALL` và `FEATURE_MAP_ROWS_G` trong `Rigapro.html` ĐÃ được tái sinh từ FEATURE_MAP.md này (2.4) — kể cả 22 hàng G mà 2.3 bỏ sót (9 hàng `missing` + 13 hàng `partial` vẫn ghi sai dù đã ✅ ở 2.3; dashboard nhóm G trước đó đếm thiếu). Changelog 2.2/2.3 trong file này bị lặp 2–3 bản do sweep cũ chạy nhiều lần — chỉ là trùng lặp chữ, không ảnh hưởng số liệu (đã kiểm bằng máy).

"""
    marker = "## ❌ còn lại theo ưu tiên (30 mục đầu)"
    assert marker in text, "khong tim thay marker X-con-lai"
    text = text.replace(marker, changelog + marker, 1)
    # ---- viet lai bang "X con lai" top-30 ----
    top_start = text.find(marker)
    top_end = text.find("## Vấn đề đã biết", top_start)
    if top_end == -1:
        top_end = text.find("## Spot-check", top_start)
    section = text[top_start:top_end]
    xs = [i for i, r in rows.items() if r["st"] == "❌"]
    def prio(i):
        L = level_of(i)
        return {"—": 0, "L1": 1, "L4": 2, "L2": 3, "L3": 4}[L]
    xs.sort(key=lambda i: (prio(i), i))
    top30 = xs[:30]
    lines30 = []
    for i in top30:
        r = rows[i]
        lines30.append(f"| {i} | {level_of(i)} | {r['grp']} | {r['name']} | {r['note']} |")
    new_section = section
    hdr = "| # | Level | Nhóm | Tên | Ghi chú |"
    hpos = new_section.find(hdr)
    tpos = new_section.find("Tổng ❌:")
    table_new = (hdr + "\n|---:|---|---|---|---|\n" + "\n".join(lines30) + "\n\n")
    new_section = new_section[:hpos] + table_new + new_section[tpos:]
    new_section = re.sub(r"Tổng ❌: \d+ \(Level 1: \d+, Level 2: \d+, Level 3: \d+, Level 4: \d+, chưa gán Level: \d+\)\.",
                         f"Tổng ❌: {tot['❌']} (Level 1: {lvl['L1']['❌']}, Level 2: {lvl['L2']['❌']}, Level 3: {lvl['L3']['❌']}, Level 4: {lvl['L4']['❌']}, chưa gán Level: {lvl['—']['❌']}).", new_section)
    new_section = re.sub(r"Danh sách đầy đủ \d+ mục ❌ xem bảng tổng bên dưới \(lọc cột TT = ❌\)\.",
                         f"Danh sách đầy đủ {tot['❌']} mục ❌ xem bảng tổng bên dưới (lọc cột TT = ❌).", new_section)
    new_section = re.sub(r"Ưu tiên: các khoảng chưa gán Level trước \(\d+ mục\), rồi Level 1 \(\d+ mục\), Level 4 \(\d+ mục\), Level 2 \(\d+ mục\)\. Level 3: \d+ ❌\.",
                         f"Ưu tiên: Level 4 còn {lvl['L4']['❌']} mục (1485 — cần model neural style transfer, không có model web). Level 1: {lvl['L1']['❌']} ❌, Level 2: {lvl['L2']['❌']} ❌, Level 3: {lvl['L3']['❌']} ❌, chưa gán Level: {lvl['—']['❌']} ❌.", new_section)
    text = text[:top_start] + new_section + text[top_end:]
    # Tieu de muc X-con-lai: chi con 1 muc, khong phai "30 muc dau" nua.
    text = text.replace("## ❌ còn lại theo ưu tiên (30 mục đầu)",
                        "## ❌ còn lại theo ưu tiên (còn 1 mục)", 1)
    open(path, "w", encoding="utf-8").write(text)
    print("FLIPS APPLIED:", len(applied))
    print("  theo nhom:", {g: sum(1 for i, _, _ in applied if rows[i]['grp'] == g) for g in sorted(set(rows[i]['grp'] for i, _, _ in applied))})
    print("  X->V:", sum(1 for _, o, _ in applied if o == "❌"), " Y->V:", sum(1 for _, o, _ in applied if o == "🟡"), " X->Y:", sum(1 for _, o, n in applied if o == "❌" and n == "🟡"))
    print("MISMATCH (khong ap):", mismatch)
    print("TOTAL:", tot, " -> ✅", f"{tot['✅']/20.6:.1f}%", " 🟡", f"{tot['🟡']/20.6:.1f}%", " ❌", f"{tot['❌']/20.6:.1f}%")
    print("PER GROUP:", {g: (c['t'], c['✅'], c['🟡'], c['❌']) for g, c in sorted(grp.items())})
    print("PER LEVEL:", {k: (v['t'], v['✅'], v['🟡'], v['❌']) for k, v in lvl.items()})
    print("REMAINING X:", len(xs), xs)
    # ---- kiem lai toan bo bang tong trong file vua ghi ----
    t2 = open(path, encoding="utf-8").read()
    rows2 = {}
    for ln in t2.split("\n"):
        m = ROW_RE.match(ln)
        if m: rows2[int(m.group(1))] = m.group(3)
    assert len(rows2) == 2060 and sorted(rows2) == list(range(1, 2061)), "FAIL kiem lai: so dong/ID"
    from collections import Counter
    c2 = Counter(rows2.values())
    assert (c2['✅'], c2['🟡'], c2['❌']) == (tot['✅'], tot['🟡'], tot['❌']), "FAIL kiem lai: tong"
    for pat, label in [
        (rf"\| ✅ làm thật \| {fmt(tot['✅']).replace('.', ',')} \|", "bang tong V"),
        (rf"\| ❌ chưa có \| {tot['❌']} \|", "bang tong X"),
        (rf"\| A1 \| 1–200 \| Bone Factory \+ Auto-Rig \(27, 27b\) \| 200 \| 200 \| 0 \| 0 \|", "nhom A1"),
        (rf"\| E \| 1206–1565 \+ 1976–2060 \| Timeline/Retarget/Mocap/Project/Export \(37–39, 42, 43\) \| 445 \| 444 \| 0 \| 1 \|", "nhom E"),
        (rf"\| G \| 1901–1975 \| Workspace/View/UI \(Rigapro.html \+ 40\) \| 75 \| 74 \| 1 \| 0 \|", "nhom G"),
        (rf"\| Level 4 \| 1441–1500 \+ 195, 198 \| 62 \| 61 \| 0 \| 1 \|", "level L4"),
        (rf"\| Level 1 \| 1–70, 201–505, 1161–1340, 1901–1975 \| 630 \| 629 \| 1 \| 0 \|", "level L1"),
        (r"\| 1976–2060 \| E \| 85 \| 85 \| 0 \| 0 \|", "unlvl 1976-2060"),
        (r"\| 71–200 \| A1 \| 130 \| 130 \| 0 \| 0 \|", "unlvl 71-200"),
    ]:
        assert re.search(pat, t2), f"FAIL kiem lai: {label} khong thay trong file"
    print("VERIFY TABLES: OK (tong/nhom/level/unlvl khop so dem bang may)")
    return 0

if __name__ == "__main__":
    sys.exit(main())
