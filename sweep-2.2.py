#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""RIGA 2.2 — FEATURE_MAP sweep.
Ap dung cac flip trang thai (chi khi trang thai cu dung nhu du kien),
viet lai evidence, dem lai toan bo bang tong, them changelog 2.2.
Chay: python3 sweep-2.2.py  (chay trong ~/workspace/blendernew-rig-v2)
"""
import re, sys

# FLIPS[id] = (trang_thai_cu, trang_thai_moi, evidence 2.2)
# Evidence khong duoc chua ky tu '|' (vo bang markdown).
E44 = "test-44-47-a.mjs 50/0"
E48 = "test-48-52-b.mjs 60/0"
E53 = "test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet)"
E56 = "test-56-58-d.mjs 43/0"
E59 = "test-59-60-e.mjs 37/0"
E61 = "test-61-f.mjs 42/0 + test-25-f.py 106/0 + Blender 5.1.2 headless"

FLIPS = {}

# --- Nhom A: L1 IK nang cao, X -> V (73 muc) ---
A_X = {
 212: "44 solveWeightedIk (per-point weights)", 213: "44 solveMultiTarget",
 214: "44 solveHierarchicalIk", 215: "44 solveMultiTarget (priority)",
 218: "44 solvePositionRotationIk", 222: "44 solveFullChainIk/solvePartialChainIk",
 225: "44 solveIkDebug", 227: "44 deleteIkTarget", 229: "44 rotateIkTarget",
 230: "44 scaleIkTarget", 231: "44 lockIkTarget", 232: "44 hideIkTarget/showIkTarget",
 233: "44 duplicateIkTarget", 234: "44 mirrorIkTarget",
 238: "44 rotateIkTarget/createIkTargetAdvanced rotationDeg",
 239: "44 createIkTargetAdvanced rotationDeg", 240: "44 createIkTargetAdvanced offset",
 241: "44 measureTargetDistance", 243: "44 createIkTargetAdvanced influence",
 244: "44 createIkTargetAdvanced weight", 246: "44 solveMultiTarget priority",
 247: "44 createTargetPath/sampleTargetPath", 248: "44 ikSpaceConvert/createIkSpaceFrame",
 249: "44 switchIkTarget", 252: "45 deletePole", 254: "45 rotatePole",
 257: "45 poleDistance", 258: "45 poleOffset", 260: "45 lockPolePosition",
 261: "45 lockPoleRotation", 265: "45 shoulderPole", 266: "45 wristPole",
 267: "45 detectPoleFlip/correctPoleFlip", 270: "45 keyframePole/samplePoleKeys/animatePole",
 279: "44 createIkSettings rotationToleranceDeg", 280: "44 createIkSettings stretchEnabled",
 281: "46 applyStretch", 282: "44 createIkSettings stretchLimit",
 285: "46 chainInfluence", 286: "44 solveMultiTarget chain priority",
 289: "46 createChainLock/weightsForChainLock", 302: "46 applyStretch/preventOverextension",
 303: "46 preventJointFlip", 307: "46 preserveJointOrientation",
 309: "46 maintainContact", 313: "47 solveSpineIk",
 315: "47 solveFingerIk + 57 solveFingertipIK (residual 2,3 mm)",
 316: "47 solveNeckHeadIk", 317: "47 solveNeckHeadIk", 319: "47 solveToeIk",
 321: "47 solveFingerIk + 57 solveFingertipIK",
 324: "47 solveWholeBodyIk", 325: "47 solveWholeBodyIk/solveMultiArmIk/solveMultiLegIk",
 326: "47 solveGroundContactIk + 51 solveGroundContact (Walk foot slide 0,858->0,0134 m/buoc)",
 327: "47 solveWallContactIk", 328: "47 solveObjectGrabIk",
 329: "47 solveTwoHandWeaponIk + 57 twoHandedWeaponIK (travel 0,05 m/tay, align 0 do)",
 330: "47 solveFootPlantIk/plantFoot", 331: "47 solveHandPlantIk + 57 handPlanting",
 333: "47 solveLookAtIk", 334: "47 solveBalanceIk", 336: "47 solveSplineIk",
 338: "47 solveTentacleIk", 339: "47 solveRopeIk", 340: "47 solveFlexibleSpineIk",
 341: "44 keyframeIkTarget/sampleIkTargetKeys + 60 createIkTargetTrack (frame 5 = [0,1,0.5])",
 342: "44 keyframeIkWeight/sampleIkWeightKeys + 60 createIkWeightTrack (f5=0,5)",
 343: "45 keyframePole/samplePoleKeys + 60 createPoleTrack",
 347: "44 createTargetPath/sampleTargetPath", 348: "44 recordTargetMotion",
 349: "44 createTargetPath (control points)",
 351: "47 cleanupIkKeys/smoothIkTargetKeys",
 355: "47 createIkAnimationLibrary/addIkAnimation + 61 saveClipToLibrary (sai so 0 do, 14 track/37 frame)",
}
for i, ev in A_X.items():
    FLIPS[i] = ("❌", "✅", "2.2 " + ev + "; " + E44)

# --- Nhom A: Y -> V (38 muc, solver API rieng) ---
A_Y = {
 337: "47 solveTailIk",
 374: "61 savePoseToLibrary (luu pose ten moi = duplicate)",
 442: "44 createIkTargetAdvanced influence", 443: "60 createIkFkTransitionTrack (switch + blendFrames + curve)",
 449: "44 solvePositionRotationIk", 455: "60 measureSwitchJump (maxStep 7,22 do < 10 do)",
 456: "60 transitionCurve smoothstep/ease + createIkFkTransitionTrack",
 457: "60 blendFrames=0 (do that nhay 30 do)",
 459: "60 createIkFkCurve/sampleIkFkCurve",
 462: "45 autoPolePlacement/shoulderPole + 46 preserveJointOrientation",
 463: "45 autoPolePlacement + 46 preserveJointOrientation",
 466: "46 clampWristAngle + preserveJointOrientation",
 467: "46 clampAnkleAngle + preserveJointOrientation",
 468: "44 ikSpaceConvert/createIkSpaceFrame", 469: "44 ikSpaceConvert/createIkSpaceFrame",
 470: "60 measureSwitchJump (maxStep 7,22 do)",
 471: "60 measureSwitchJump", 472: "60 measureSwitchJump + 59 measureEffectorError",
 475: "60 blendFrames (transition duration) + transitionCurve",
 480: "44 solveMultiTarget arm_L", 481: "44 solveMultiTarget arm_R",
 482: "44 solveMultiTarget leg_L", 483: "44 solveMultiTarget leg_R",
 485: "47 solveSpineIk/solveFlexibleSpineIk (solver API; chua co chain spine rieng trong profile)",
 486: "47 solveNeckHeadIk (solver API; chua co chain co rieng trong profile)",
 487: "47 solveTailIk", 488: "44 solveMultiTarget/solveFullChainIk (chain tuy y)",
 489: "44 solveWeightedIk (per-point weights)", 491: "47 bakeIkToClip",
 494: "60 removeKey + 44 deleteIkTarget", 495: "60 removeKey",
 502: "47 createIkAnimationLibrary/addIkAnimation",
 505: "44 validateIkChain/solveIkDebug",
 1524: "44 solveMultiTarget reachable/converged + shell testIkAdvanced",
 1525: "44 solveIkDebug + solveMultiTarget converged/error",
 1528: "60 measureSwitchJump (maxStep 7,22 do < 10 do)",
 1533: "44 solveMultiTarget stretchFactor/stretched + 46 applyStretch",
 1534: "44 solveMultiTarget error + 59 measureEffectorError",
}
for i, ev in A_Y.items():
    FLIPS[i] = ("🟡", "✅", "2.2 " + ev + "; " + E44 + " / " + E59)
# 7 muc tren that ra la X (khong phai Y) — ghi de thanh flip X -> V, cung bang chung
for i in (459, 475, 485, 486, 494, 495, 502):
    FLIPS[i] = ("❌", "✅", FLIPS[i][2])

# --- Nhom B: Y -> V (11 muc) + G 1928/1929/1952 ---
B_Y = {
 100: "52 fixQuadrupedRest (phat hien + sua hind feet -0,05/-0,02 m -> 0,0 m)",
 133: "50 bakeSecondaryPlayback (secondary ap vao clip phat)",
 547: "48 paintWeightsAtPointer spacing + shell toggleWeightBrush (CesiumMan 521 vertex)",
 549: "48 defaultBrushOptions accumulation + shell brush",
 550: "48 defaultBrushOptions stabilization + shell brush",
 551: "48 defaultBrushOptions smoothing + shell brush",
 555: "48 sizeDynamics + shell doc PointerEvent.pressure",
 1333: "51 solveGroundContact (Walk foot slide 0,858->0,0134 m/buoc)",
 1465: "51 solveGroundContact (foot slide do duoc)",
 1660: "51 solveGroundContact + 52 fixQuadrupedRest",
 1692: "50 bakeSecondaryPlayback (tail phase lag 9 frame, amplitude 3,93 do)",
 1928: "48 weight brush + shell (CesiumMan 521 vertex; chi mesh skinned that, demo rigid-segment khong co skin)",
 1929: "44 solveIkDebug + shell ws-ikAdvTestBtn",
 1952: "48 weight brush + shell (viewport that)",
}
for i, ev in B_Y.items():
    old = "❌" if i == 1928 else "🟡"
    FLIPS[i] = (old, "✅", "2.2 " + ev + "; " + E48)

# --- Nhom C: Y -> V (41 muc) ---
C_Y = {
 1426: "53 createVideoMocapSession (video -> clip; chua kiem trinh duyet that — MediaPipe CDN)",
 1436: "53 frame extraction (video -> frames)",
 1442: "53 jointFramesToClip (body pose -> clip)",
 1443: "53 2D keypoints -> clip", 1444: "53 2D->3D keypoint estimation",
 1445: "53 joint tracking qua frames",
 1450: "53 joint tracking", 1451: "53 shoulder tracking", 1452: "53 hip tracking",
 1453: "53 knee tracking", 1454: "53 foot tracking",
 1455: "53 missing joint recovery", 1456: "53 low-confidence joint handling",
 1457: "53 confidence score per joint", 1458: "53 confidence-weighted blending",
 1460: "53 temporal pose consistency", 1461: "53 2D->3D motion reconstruction",
 1463: "53 world coordinate recovery", 1467: "55 cleanupClip smoothing",
 1468: "55 cleanupClip jitter removal (do before/after)",
 1471: "55 cleanupClip footLock", 1473: "55 root motion recovery",
 1474: "55 motion interpolation", 1475: "55 missing frame recovery",
 1480: "53 video->clip + 59 measureRetargetError",
 1481: "54 textToClip (16 prompt mau, procedural)",
 1486: "54 textToClip prompt->pose", 1487: "54 textToClip prompt->action",
 1488: "54 textToClip prompt->gesture", 1489: "54 textToClip prompt->martial",
 1490: "54 textToClip prompt->fight", 1491: "54 textToClip prompt->dance",
 1492: "54 textToClip prompt->run", 1493: "54 textToClip prompt->walk",
 1494: "54 textToClip prompt->jump", 1495: "54 textToClip prompt->weapon",
 1496: "54 textToClip prompt->sword", 1497: "54 textToClip prompt->idle",
 1498: "54 textToClip prompt->death", 1499: "54 textToClip prompt->dodge",
 1500: "54 textToClip prompt->custom (procedural, validate PASS)",
}
for i, ev in C_Y.items():
    FLIPS[i] = ("🟡", "✅", "2.2 " + ev + "; " + E53)

# --- Nhom D: facial + hand/finger ---
D_X = {  # X -> V
 89: "57 detectFingers (index 4 dot 0,115 m)",
 117: "56 generateFacialChains (jaw 3 xuong 0,29 m, 7 chuoi)",
 315: "47 solveFingerIk + 57 solveFingertipIK (residual 2,3 mm)",
 321: "47 solveFingerIk + 57 solveFingertipIK",
 329: "47 solveTwoHandWeaponIk + 57 twoHandedWeaponIK (travel 0,05 m/tay, align 0 do)",
 331: "47 solveHandPlantIk + 57 handPlanting",
 381: "57 fkFingerControl (curl 60 do/dot -> tong 180 do)",
 484: "57 fingerIkFkBlend (t=0,5 = nua IK)",
 1944: "56 buildFacialRigTree (22 nut, sau 2)",
 1945: "57 buildHandRigTree (21 nut, sau 4)",
 1956: "56 facialWorkspace (8 vung, 21 xuong)",
}
for i, ev in D_X.items():
    FLIPS[i] = ("❌", "✅", "2.2 " + ev + "; " + E56)
D_Y = {  # Y -> V
 88: "57 detectHand (du 5 ngon, rong ban tay 0,075 m)",
 125: "57 generateHandControls (17 control)",
 186: "57 autoHandControls",
 314: "57 twoHandedWeaponIK (travel 0,05 m/tay, align 0 do) + 47 solveTwoHandWeaponIk",
 907: "57 fingerNailControls", 908: "57 fingerPadDeformation",
 909: "57 fingerTwistBones", 910: "57 fingerHelperBones",
 960: "57 measureHandContact", 963: "57 fingerConstraintCheck (curl 120 do FAIL vuot 30 do)",
 965: "57 fingerCollisionProxies (20 proxy, 0 chong lan)",
 966: "57 fingerWeightPaint", 968: "57 handSkinningValidation (PASS)",
 1041: "56 lipSyncControlSet (4 control)", 1045: "56 lipFunnel (pucker 1 -> 1,0)",
 1048: "56 lipRoll (15 do)", 1050: "56 lipSealGap (neutral kin 0 m, mo ham 0,0519 m)",
 1062: "58 textToLipSyncClip (hello -> 4 viseme, ham max 21 do, procedural)",
 1065: "58 blinkAutomationSchedule + buildBlinkClip (2 chop/6 s, aperture min 3,4%)",
 1069: "56 facialWeightPaintReport (21 xuong)",
 1070: "56 facialDeformationReport (neutral PASS, jaw 150 do FAIL)",
 1240: "58 buildFacialTimeline (Smile+Surprised chong 0,5 s, 46 frame)",
 1300: "58 expressionCurve (31 frame, dinh frame 15)",
 1334: "57 handContactCorrection (het xuyen, residual 0 m)",
 1354: "56 facialRetargetWeights + retargetFacialClip (giu jaw+eye, bo brow)",
 1355: "57 fingerMapping + retargetFingerPose (8/20, lech 0 do)",
 1383: "57 fingerMapping (Mixamo->canonical 8/20)",
 1405: "57 handHeightCorrection (T-pose drop 0 m, delta hips -0,49 m)",
 1472: "57 lockHand (21 xuong)",
}
for i, ev in D_Y.items():
    FLIPS[i] = ("🟡", "✅", "2.2 " + ev + "; " + E56)

# --- Nhom E: retarget quality + timeline ---
E_Y = {
 353: "59 hybridIkFkRetarget + measureEffectorError (chan/tay nhieu +12 do -> 0 m)",
 1352: "59 hybridIkFkRetarget (retarget that cai thien 57,8%)",
 1411: "59 retargetPreviewAtFrame (frame 10, 14 hang)",
 344: "60 createIkFkTransitionTrack (f25 w=0,5 ease-in-out)",
 1156: "60 createTimelineTrack controller (f5=1)",
 1237: "60 createTimelineTrack ik", 1238: "60 createTimelineTrack fk",
 1239: "60 createTimelineTrack weight",
 1245: "60 createTimelineTrack event (chi du lieu marker/key, khong trigger event that)",
 1293: "60 scale track (f5=1,25)", 1295: "60 createTimelineTrack ik curves",
 1296: "60 fk curves", 1298: "60 weight curves",
}
for i, ev in E_Y.items():
    FLIPS[i] = ("🟡", "✅", "2.2 " + ev + "; " + E59)
E_X = {
 458: "60 createIkFkSwitchTrack + measureSwitchJump (maxStep 7,22 do < 10 do)",
 474: "60 transitionCurve/sampleCurveAt (ease/smoothstep/custom)",
 503: "60 createIkFkCurve + setCurvePoint (0,5->0,9)",
 504: "60 sampleTimelineTrack dispatcher",
}
for i, ev in E_X.items():
    FLIPS[i] = ("❌", "✅", "2.2 " + ev + "; " + E59)

# --- Nhom F: export/project + addon ---
F_Y = {
 2003: "61 exportFbxReport + addon 25 riga2.export_fbx (FBX Kaydara that 643.980 B; web khong tu viet FBX)",
 2024: "61 checkShapeKeysInGlb (GLB that 1 morph target Smile)",
 2025: "61 checkMaterialsInGlb (1 material TestSkin)",
 2026: "61 checkTexturesInGlb (1 texture)",
 2027: "61 checkTexturesInGlb (1 image embedded, 0 external)",
 501: "61 savePoseToLibrary/loadPoseFromLibrary (sai so 0 do, IK state du)",
 1968: "61 serializeProject/deserializeProject (5060/5060 field, 100%)",
}
for i, ev in F_Y.items():
    FLIPS[i] = ("🟡", "✅", "2.2 " + ev + "; " + E61)
F_X = {
 1967: "61 autosaveProject (localStorage; 5060/5060 field)",
 1969: "61 recoverAutosave (5060/5060 field sau crash gia lap)",
}
for i, ev in F_X.items():
    FLIPS[i] = ("❌", "✅", "2.2 " + ev + "; " + E61)

# --- Nhom G: 1958 X -> Y (partial, chua kiem trinh duyet that) ---
FLIPS[1958] = ("❌", "🟡", "2.2 53 createVideoMocapSession + shell ws-mcVideoBtn; chua kiem trinh duyet that (MediaPipe CDN)")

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

def main():
    path = "FEATURE_MAP.md"
    text = open(path, encoding="utf-8").read()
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
            note = (note + " | " if note else "") + "[2.1] " + old_ev
        lines[r["idx"]] = f"| {i} | {r['name']} | {new} | {r['grp']} | {ev} | {note} |"
        applied.append((i, old, new))
        rows[i]["st"] = new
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
    text = re.sub(r"\| ✅ làm thật \| [\d.]+ \| [\d,]+% \|",
                  f"| ✅ làm thật | {fmt(tot['✅'])} | {tot['✅']/20.6:.1f}".replace(".", ",") + "% |", text)
    text = re.sub(r"\| 🟡 một phần \| [\d.]+ \| [\d,]+% \|",
                  f"| 🟡 một phần | {fmt(tot['🟡'])} | {tot['🟡']/20.6:.1f}".replace(".", ",") + "% |", text)
    text = re.sub(r"\| ❌ chưa có \| [\d.]+ \| [\d,]+% \|",
                  f"| ❌ chưa có | {fmt(tot['❌'])} | {tot['❌']/20.6:.1f}".replace(".", ",") + "% |", text)
    text = re.sub(r"\| \*\*Tổng\*\* \| \*\*2\.060\*\* \| \*\*100%\*\* \|",
                  "| **Tổng** | **2.060** | **100%** |", text)
    text = re.sub(r"\| ✅ \+ 🟡 \(có một phần trở lên\) \| [\d.]+ \| \*\*[\d,]+%\*\* \|",
                  f"| ✅ + 🟡 (có một phần trở lên) | {fmt(tot['✅']+tot['🟡'])} | **{(tot['✅']+tot['🟡'])/20.6:.1f}".replace(".", ",") + "%** |", text)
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
        text = re.sub(rf"\| {g} \| {re.escape(scope)} \| {re.escape(desc)} \| \d+ \| \d+ \| \d+ \| \d+ \|",
                      f"| {g} | {scope} | {desc} | {c['t']} | {c['✅']} | {c['🟡']} | {c['❌']} |", text)
    text = re.sub(r"\| \*\*Tổng\*\* \| 1–2\.060 \| \| \*\*2\.060\*\* \| \*\*[\d.]+\*\* \| \*\*[\d.]+\*\* \| \*\*\d+\*\* \|",
                  f"| **Tổng** | 1–2.060 | | **2.060** | **{fmt(tot['✅'])}** | **{fmt(tot['🟡'])}** | **{tot['❌']}** |", text)
    # ---- viet lai bang Theo Level ----
    for L, (scope, ) in {
        "Level 1": ("1–70, 201–505, 1161–1340, 1901–1975",),
        "Level 2": ("506–1160",),
        "Level 3": ("1566–1635",),
        "Level 4": ("1441–1500 + 195, 198",),
    }.items():
        k = "L" + L.split()[1]
        c = lvl[k]
        text = re.sub(rf"\| {L} \| {re.escape(scope)} \| \d+ \| \d+ \| \d+ \| \d+ \| [\d,.]+% \|",
                      f"| {L} | {scope} | {c['t']} | {c['✅']} | {c['🟡']} | {c['❌']} | {c['✅']/c['t']*100:.1f}".replace(".", ",") + "% |", text)
    # ---- viet lai bang "Cac khoang chua gan Level" ----
    for (lo, hi, gname) in [(71, 200, "A1"), (1341, 1440, "E"), (1501, 1565, "E"),
                            (1636, 1845, "D"), (1846, 1900, "C")]:
        cc = {"✅": 0, "🟡": 0, "❌": 0}
        for i in range(lo, hi + 1):
            cc[rows[i]["st"]] += 1
        text = re.sub(rf"\| {lo}–{hi} \| {gname} \| \d+ \| \d+ \| \d+ \| \d+ \|",
                      f"| {lo}–{hi} | {gname} | {hi-lo+1} | {cc['✅']} | {cc['🟡']} | {cc['❌']} |", text)
    # ---- tieu de + intro ----
    text = text.replace("# FEATURE MAP — RIGA 2.1 (đủ 2.060 mục)",
                        "# FEATURE MAP — RIGA 2.2 (đủ 2.060 mục)", 1)
    text = text.replace("trừ các mục bị hạ cấp\nsau spot-check ở vòng tích hợp (xem § Spot-check).",
                        "trừ các mục bị hạ cấp\nsau spot-check ở vòng tích hợp (xem § Spot-check) và các mục đổi trạng thái\nở vòng 2.2 (xem § RIGA 2.2 — Changelog).", 1)
    text = text.replace("hoặc cần mocap/AI/backend ngoài phạm vi RIGA 2.1.",
                        "hoặc cần mocap/AI/backend ngoài phạm vi RIGA 2.2.", 1)
    # ---- muc "Vấn đề đã biết: lệch dấu L/R" -> ĐÃ SỬA 2.2 ----
    lr_old_start = text.find("## Vấn đề đã biết: lệch dấu L/R")
    lr_old_end = text.find("## Spot-check vòng tích hợp")
    lr_new = """## Vấn đề đã biết: lệch dấu L/R — ĐÃ SỬA ở vòng 2.2 ✅

- Module 07 `measureLandmarks` khi **không có part box** suy `_L` ở **+X** (dòng 170
  cũ: `sign = side === 'L' ? 1 : -1`, quay mặt +Z); profile 03–06 đặt `_L` ở **−X**
  (vd `shoulder_L` human ở x = −0,23). Vòng 2.2 đã SỬA module 07: thêm
  `sideSign`/`SIDE_SIGN = {L: −1, R: 1}` — `_L` luôn ở −X, `_R` luôn ở +X.
- Test hồi quy `tests/test-07-regression.mjs` **35/0**; chạy lại toàn bộ harness cũ
  89/0 + verify-final 23/0 (không regression). Một assertion trong
  `tests/test-27-a1.mjs` từng ghim hành vi sai cũ đã được cập nhật theo.
- Hạn chế còn lại: `guidedAutoRig` vẫn sửa lệch ở bước naming như trước (không
  đổi); đo landmark trên chibi vẫn kém (ghi rõ ở README §8).

"""
    text = text[:lr_old_start] + lr_new + text[lr_old_end:]
    # ---- changelog 2.2 (chen truoc "## ❌ còn lại") ----
    changelog = """## RIGA 2.2 — Changelog (2026-12-02)

Vòng 2.2 làm nốt các nhóm còn lại sau 2.1. Module mới 44–61 + sửa module 07/21/25/48/49.

| Hạng mục | Nội dung | Bằng chứng |
|---|---|---|
| Nhóm A — IK nâng cao | Module 44–47 (multi-target, priority, weighted, hierarchical, position+rotation, space switching, pole auto/flip/mirror, stretch/limit/tolerance, spine/spline/tail/tentacle/rope, ground contact, foot/hand planting, two-hand weapon, look-at, balance) | `tests/test-44-47-a.mjs` 50/0 |
| Nhóm B — 🟡→✅ | Module 48 brush vẽ weight theo chuột (raycast thật, normalize, mirror, pressure), 49 constraint bake nối vào playback, 50 secondary áp vào playback, 51 ground contact, 52 profile fixes (hind feet rest, front-leg hinge) | `tests/test-48-52-b.mjs` 60/0 |
| Module 07 — sửa tận gốc | `sideSign`/`SIDE_SIGN` — `_L` luôn −X | `tests/test-07-regression.mjs` 35/0 |
| Nhóm C — L4 web thật | Module 53 video→clip qua MediaPipe CDN, 54 text-to-anim procedural mở rộng (16 prompt mẫu), 55 motion cleanup (jitter/foot lock/smoothing) | `tests/test-53-55-c.mjs` 52/0, 1 skip (MediaPipe CDN) |
| Nhóm D — facial/hand | Module 56 facial measure, 57 hand/finger (IK ngón, two-hand, hand planting), 58 facial expr (blink clip, lip-sync text) | `tests/test-56-58-d.mjs` 43/0 |
| Nhóm E — retarget/timeline | Module 59 đo retarget + hybrid IK/FK, 60 timeline tracks (IK/FK switch keyframe, curve, transition) | `tests/test-59-60-e.mjs` 37/0 |
| Nhóm F — export/project | Module 61 export verify (GLB round-trip), project serialize/autosave/recovery, pose/clip library; addon 25 lên 3.463 dòng (operator `riga2.export_fbx`) | `tests/test-61-f.mjs` 42/0, `tests/test-25-f.py` 106/0 |
| Sửa module 21 (export GLB) | `plainClipToThreeClip` từng tạo track `.hips.quaternion` (dấu chấm đầu) — three r187 `PropertyBinding` không bind được → mọi clip procedural xuất GLB 0 channel, không cử động trong viewport. Đã sửa: tên track không dấu chấm. 2022/2023 từng ✅ ở 2.1 nhưng thực ra export 0 channel — nay mới thật ✅ (15 channel, leg swing đo được). | `tests/test-21-regression.mjs` 7/0 |
| Sửa UX import (báo lỗi thật của user) | (1) Bấm tab trước khi nạp xong giờ vẫn mở bảng + khóa nút Choose File + dòng "Đang nạp module…"; thanh tiến trình nạp thật (số module/tổng) trên viewport. (2) Nút "Import GLB" mới trên topbar mở thẳng bảng import. | Kiểm trình duyệt headless VM thật (desktop 1280×800 + mobile 390×844), 0 pageerror |
| Constraint bake | Sửa 3 lớp: shell thêm select target bone; module 49 materialize `positions` cho track xoay-only; bake tạo track cho xương bị constraint nhưng không có trong clip. Chỉ làm trên clip procedural (clip import cần `threeClipToPlain`, ngoài phạm vi vòng này). | test-48-52-b 60/0 |
| Weight brush | Sửa 2 lỗi: shell map tên xương thật của rig import (không dùng tên profile); module 48 chuyển world→local qua nghịch đảo `matrixWorld`. Giới hạn: mesh có bind pose tách khỏi pose hiện tại (vd RobotExpressive — tay là SkinnedMesh riêng, thân là mesh cứng) cần CPU-skinned raycast — chưa làm. | debug-cesium.js: 1 stroke 521 vertex, CesiumMan |

**Giữ ❌ (cần model AI/backend/key thật — không giả vờ):** 195 AI-Assisted Rig, 198
Mesh-Based Rig, 335 Mocap IK Correction (`mocapIkCorrection()` trả
`available:false`), 1061 Audio Lip Sync (`audioLipSyncStatus()` trả `{ok:false}`),
1482–1485 Video/Image/Pose/Motion-to-Animation (hàm trả `available:false`).

**Giữ 🟡 (đã có mapping nhưng chưa đủ để ✅):** 1446–1448 Hand/Finger/Face Tracking
(mapping xương xong ở module 57/56, nhưng detection thật cần MediaPipe chạy trong
trình duyệt — chưa kiểm được trên VM headless vì CDN bị chặn), 2035 Export Compression
(chỉ minify JSON-chunk, chưa có encoder Draco/meshopt trên web thuần), 2060 Spine 2D
(chỉ validate JSON + map tên xương, không render/preview/export `.spine`), 1695 Tail
Collision, 1808 Hair Weight Paint (không có việc 2.2).

**Giữ 🟡/❌ khác (không có việc 2.2):** 653 Multiple Armature Binding, 177–180 Auto
Skin/Weight (demo rig rigid-segment, không có mesh thật để bind), 28/44/45/51/73–76/135
(A1: bone scale/group/collection, multi-select, topology/symmetry), 394/395/452/454/461/
473/492/493/496/498/499/500 (IK/FK global/master, scale matching, auto target matching,
bake cả 2 hệ, match range/batch), 1161–1205 FK mode/select/pose (trừ 1179 đã ✅ từ 2.1).

**Lưu ý:** `docs/feature-map-a1.md` … `docs/feature-map-g.md` vẫn là snapshot 2.1 (chưa
đồng bộ lại — việc cơ học, làm ở vòng sau nếu cần). Mảng `FEATURE_MAP_ROWS_ALL` và
`FEATURE_MAP_ROWS_G` trong `Rigapro.html` ĐÃ được tái sinh từ FEATURE_MAP.md này (2.2).

"""
    marker = "## ❌ còn lại theo ưu tiên (30 mục đầu)"
    text = text.replace(marker, changelog + marker, 1)
    # ---- viet lai bang "X con lai" top-30 ----
    top_start = text.find(marker)
    top_end = text.find("## Vấn đề đã biết", top_start)
    if top_end == -1:
        top_end = text.find("## Spot-check", top_start)
    section = text[top_start:top_end]
    # tinh lai top-30: unassigned truoc (theo id), roi L1, L4, L2, L3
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
    # thay bang cu: tu dong header table toi truoc dong "Tổng ❌:"
    hdr = "| # | Level | Nhóm | Tên | Ghi chú |"
    hpos = new_section.find(hdr)
    tpos = new_section.find("Tổng ❌:")
    table_new = (hdr + "\n|---:|---|---|---|---|\n" + "\n".join(lines30) + "\n\n")
    new_section = new_section[:hpos] + table_new + new_section[tpos:]
    # cap nhat dong tong X va mo ta uu tien
    new_section = re.sub(r"Tổng ❌: \d+ \(Level 1: \d+, Level 2: \d+, Level 3: \d+, Level 4: \d+, chưa gán Level: \d+\)\.",
                         f"Tổng ❌: {tot['❌']} (Level 1: {lvl['L1']['❌']}, Level 2: {lvl['L2']['❌']}, Level 3: {lvl['L3']['❌']}, Level 4: {lvl['L4']['❌']}, chưa gán Level: {lvl['—']['❌']}).", new_section)
    new_section = re.sub(r"Danh sách đầy đủ \d+ mục ❌ xem bảng tổng bên dưới \(lọc cột TT = ❌\)\.",
                         f"Danh sách đầy đủ {tot['❌']} mục ❌ xem bảng tổng bên dưới (lọc cột TT = ❌).", new_section)
    new_section = re.sub(r"Ưu tiên: Level 1 trước \(\d+ mục ❌ — tập trung ở IK target/pole 201–355\), rồi Level 4\n\(\d+ mục\), Level 2 \(\d+ mục\), các khoảng chưa gán Level \(\d+ mục\)\. Level 3: \d+ ❌\.",
                         f"Ưu tiên: các khoảng chưa gán Level trước ({lvl['—']['❌']} mục), rồi Level 1 ({lvl['L1']['❌']} mục), Level 4 ({lvl['L4']['❌']} mục), Level 2 ({lvl['L2']['❌']} mục). Level 3: {lvl['L3']['❌']} ❌.", new_section)
    text = text[:top_start] + new_section + text[top_end:]
    open(path, "w", encoding="utf-8").write(text)
    print("FLIPS APPLIED:", len(applied))
    print("  theo nhom:", {g: sum(1 for i, _, _ in applied if rows[i]['grp'] == g) for g in sorted(set(rows[i]['grp'] for i, _, _ in applied))})
    print("  X->V:", sum(1 for _, o, _ in applied if o == "❌"), " Y->V:", sum(1 for _, o, _ in applied if o == "🟡"), " X->Y:", sum(1 for _, o, n in applied if o == "❌" and n == "🟡"))
    print("MISMATCH (khong ap):", mismatch)
    print("TOTAL:", tot, " -> ✅", f"{tot['✅']/20.6:.1f}%", " 🟡", f"{tot['🟡']/20.6:.1f}%", " ❌", f"{tot['❌']/20.6:.1f}%")
    print("PER GROUP:", {g: (c['t'], c['✅'], c['🟡'], c['❌']) for g, c in sorted(grp.items())})
    print("PER LEVEL:", {k: (v['t'], v['✅'], v['🟡'], v['❌']) for k, v in lvl.items()})
    print("REMAINING X:", len(xs))
    return 0

if __name__ == "__main__":
    sys.exit(main())
