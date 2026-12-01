# RIGA 2.1 — tests/test-25-f.py (group F)
# Pure-python tests for js/riga2/25-blender-addon.py. Runs with plain python3,
# no Blender needed (the addon imports bpy inside try/except, so HAS_BPY is
# False here and every Blender-only function must raise RuntimeError).
#   python3 tests/test-25-f.py
# Prints "PASS name" / "FAIL name — detail" per test and a final
# "N passed, M failed" line. Exit code 1 when any test fails.

import importlib.util
import json
import math
import os
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ADDON_PATH = os.path.join(HERE, "..", "js", "riga2", "25-blender-addon.py")

spec = importlib.util.spec_from_file_location("riga2_addon_f", ADDON_PATH)
addon = importlib.util.module_from_spec(spec)
spec.loader.exec_module(addon)

PASSED = 0
FAILED = 0


def check(name, cond, detail=""):
    global PASSED, FAILED
    if cond:
        PASSED += 1
        print("PASS %s" % name)
    else:
        FAILED += 1
        print("FAIL %s — %s" % (name, detail))


def expect_raises(name, exc_types, fn, *args, **kwargs):
    try:
        fn(*args, **kwargs)
    except exc_types:
        check(name, True)
    except Exception as exc:  # noqa: BLE001 - test helper
        check(name, False, "wrong exception: %s: %s" % (type(exc).__name__, exc))
    else:
        check(name, False, "no exception raised")


# --- F.1: profiles still validate -------------------------------------------
check("profile human valid", addon.validate_profile(addon.HUMAN_PROFILE)["ok"])
check("profile monster valid", addon.validate_profile(addon.MONSTER_PROFILE)["ok"])
check("human has 21 bones", len(addon.HUMAN_PROFILE["bones"]) == 21)
check("monster has 27 bones", len(addon.MONSTER_PROFILE["bones"]) == 27)

# --- F.1: bone-name aliases (same canonical names as module 19) -------------
check("normalize strips case/punct",
      addon.normalize_bone_name("Bip01 Pelvis") == "bip01pelvis")
check("alias pelvis -> hips", addon.canonical_bone_name("pelvis") == "hips")
check("alias Bip01 Pelvis -> hips",
      addon.canonical_bone_name("Bip01 Pelvis") == "hips")
check("alias spine1 -> spine", addon.canonical_bone_name("spine1") == "spine")
check("alias clavicle_L -> shoulder_L",
      addon.canonical_bone_name("clavicle_L") == "shoulder_L")
check("alias thigh_L -> upperLeg_L",
      addon.canonical_bone_name("thigh_L") == "upperLeg_L")
check("alias shin_R -> lowerLeg_R",
      addon.canonical_bone_name("shin_R") == "lowerLeg_R")
check("alias wrist_L -> hand_L", addon.canonical_bone_name("wrist_L") == "hand_L")
check("alias tailtip -> tail_3", addon.canonical_bone_name("tailtip") == "tail_3")
check("unknown name -> None", addon.canonical_bone_name("wingTip42") is None)
mapped = addon.map_bone_names(["pelvis", "spine1", "nonsense_bone"])
check("map_bone_names mixed",
      mapped == {"pelvis": "hips", "spine1": "spine", "nonsense_bone": None},
      str(mapped))

# --- F.1: mirror names -------------------------------------------------------
check("mirror _L -> _R", addon.mirror_bone_name("upperArm_L") == "upperArm_R")
check("mirror .R -> .L", addon.mirror_bone_name("foot.R") == "foot.L")
check("mirror Left -> Right", addon.mirror_bone_name("handLeft") == "handRight")
check("mirror hips -> None", addon.mirror_bone_name("hips") is None)

# --- F.1: clip JSON ----------------------------------------------------------
GOOD_CLIP = {"name": "Walk", "fps": 30, "tracks": {
    "upperArm_L": {"times": [0, 0.5, 1.0],
                   "rotationsDeg": [[0, 0, 0], [10, 0, 0], [0, 0, 0]]},
    "upperLeg_R": {"times": [0, 0.5, 1.0],
                   "rotationsDeg": [[0, 0, 0], [-15, 0, 0], [0, 0, 0]]}}}
check("clip valid", addon.validate_clip_json(GOOD_CLIP)["ok"])
summary = addon.clip_json_summary(GOOD_CLIP)
check("clip summary", summary == {"ok": True, "name": "Walk", "bones": 2,
                                  "frames": 3, "fps": 30, "duration_s": 0.067},
      str(summary))
bad = {"name": "Bad", "tracks": {"upperArm_L": {"times": [0, 0.5],
                                                "rotationsDeg": [[0, 0, 0]]}}}
check("clip mismatched lengths invalid",
      not addon.validate_clip_json(bad)["ok"])
check("clip empty tracks invalid",
      not addon.validate_clip_json({"name": "E", "tracks": {}})["ok"])
check("clip not a dict invalid",
      not addon.validate_clip_json(["nope"])["ok"])

# --- F.1: driver expression allow-list --------------------------------------
ok, _ = addon.sanitize_driver_expression("IK_FK * 0.5", {"IK_FK"})
check("driver expr ok", ok)
ok, _ = addon.sanitize_driver_expression("FootRoll * 0.6 + 0.1", {"FootRoll"})
check("driver expr footroll ok", ok)
ok, err = addon.sanitize_driver_expression("IK_FK; import os", {"IK_FK"})
check("driver expr semicolon rejected", not ok, err)
ok, err = addon.sanitize_driver_expression("__import__('os')", {"IK_FK"})
check("driver expr dunder rejected", not ok, err)
ok, err = addon.sanitize_driver_expression("Other * 2", {"IK_FK"})
check("driver expr unknown var rejected", not ok, err)
ok, err = addon.sanitize_driver_expression("", {"IK_FK"})
check("driver expr empty rejected", not ok, err)

# --- F.1: format detection + bbone params ------------------------------------
check("detect glb", addon.detect_format("char.glb") == "glb")
check("detect FBX case-insensitive", addon.detect_format("CHAR.FBX") == "fbx")
check("detect obj", addon.detect_format("x.obj") == "obj")
check("detect blend", addon.detect_format("x.blend") == "blend")
check("detect unknown -> None", addon.detect_format("x.txt") is None)
check("bbone valid", addon.validate_bbone_params(segments=8, ease_in=0.5)["ok"])
check("bbone segments 0 invalid",
      not addon.validate_bbone_params(segments=0)["ok"])
check("bbone segments 33 invalid",
      not addon.validate_bbone_params(segments=33)["ok"])
check("bbone ease 3 invalid",
      not addon.validate_bbone_params(ease_in=3.0)["ok"])

# --- F.1: CLI parsing + jobs -------------------------------------------------
opts = addon.parse_cli_args(["--rig", "human", "--out", "/tmp/x.blend",
                             "--batch", "/tmp/in", "--batch-out", "/tmp/out"])
check("cli parse rig/out/batch",
      opts["rig"] == "human" and opts["out"] == "/tmp/x.blend"
      and opts["batch_dir"] == "/tmp/in" and opts["batch_out"] == "/tmp/out",
      str(opts))
opts2 = addon.parse_cli_args(["--import", "a.glb", "--export", "b.fbx",
                              "--retarget-clip", "c.json", "--retarget-scale", "0.5"])
check("cli parse import/export/retarget",
      opts2["import_path"] == "a.glb" and opts2["export_path"] == "b.fbx"
      and opts2["retarget_clip"] == "c.json" and opts2["retarget_scale"] == 0.5,
      str(opts2))
job = addon.new_job("j1", "import", "/tmp/a.glb")
check("new_job queued", job["status"] == "queued" and job["kind"] == "import")
expect_raises("new_job bad kind raises", ValueError,
              addon.new_job, "j2", "teleport")
check("progress pct", addon.print_progress(1, 4, "t") == 25.0)

# --- F.1: manifest / log / export validation (pure file I/O) ------------------
with tempfile.TemporaryDirectory() as tmp:
    manifest = os.path.join(tmp, "m.json")
    addon.write_manifest(manifest, {"jobs": 3, "done": 2})
    with open(manifest, encoding="utf-8") as fh:
        check("manifest round-trip", json.load(fh) == {"jobs": 3, "done": 2})
    log = os.path.join(tmp, "run.log")
    addon.append_log(log, "JOB j1 done")
    with open(log, encoding="utf-8") as fh:
        check("log append", "JOB j1 done" in fh.read())
    glb = os.path.join(tmp, "good.glb")
    with open(glb, "wb") as fh:
        fh.write(b"glTF" + b"\x00" * 100)
    check("validate_export_file good glb",
          addon.validate_export_file(glb, "glb")["ok"])
    bad_glb = os.path.join(tmp, "bad.glb")
    with open(bad_glb, "wb") as fh:
        fh.write(b"NOPE" + b"\x00" * 100)
    check("validate_export_file bad magic",
          not addon.validate_export_file(bad_glb, "glb")["ok"])
    check("validate_export_file missing",
          not addon.validate_export_file(os.path.join(tmp, "nope.fbx"))["ok"])
    fbx = os.path.join(tmp, "good.fbx")
    with open(fbx, "wb") as fh:
        fh.write(b"Kaydara FBX Binary  \x00" + b"\x00" * 100)
    check("validate_export_file good fbx",
          addon.validate_export_file(fbx, "fbx")["ok"])

# --- Blender-only functions must fail loudly without bpy ---------------------
check("HAS_BPY False outside Blender", addon.HAS_BPY is False)
expect_raises("create_armature needs bpy", RuntimeError,
              addon.create_armature, addon.HUMAN_PROFILE)
expect_raises("import_character needs bpy", RuntimeError,
              addon.import_character, "/tmp/x.glb")
expect_raises("export_character needs bpy", RuntimeError,
              addon.export_character, None, "/tmp/x.glb", "glb")
expect_raises("blender_auto_rig_setup needs bpy", RuntimeError,
              addon.blender_auto_rig_setup)
expect_raises("rig validation needs bpy", RuntimeError,
              addon.validate_rig, None)
expect_raises("main needs bpy", RuntimeError, addon.main, [])
check("rigify_setup honest without bpy",
      addon.rigify_setup() == {"available": False,
                               "reason": "bpy not available — not running inside Blender",
                               "how_to_enable": "Run this file inside Blender 5.1."},
      str(addon.rigify_setup()))
check("version detection without bpy",
      addon.get_blender_version() == {"has_bpy": False, "version": None,
                                      "version_string": None})
check("connection status without bpy",
      addon.connection_status()["connected"] is False)

# --- F.7 (RIGA 2.2): pure mirrors of web modules 44-47, 53-55 ------------
check("addon version 2.2.0", addon.ADDON_VERSION == (2, 2, 0))

# 44: FABRIK + two-bone + multi-target
fab = addon._fabrik([[0, 0, 0], [0.3, 0, 0], [0.6, 0, 0]], [0.3, 0.3, 0], [0.3, 0.3])
check("f7 fabrik reaches target", fab["converged"] and fab["error"] < 0.001,
      "error=%.5f" % fab["error"])
fab_far = addon._fabrik([[0, 0, 0], [0.3, 0, 0], [0.6, 0, 0]], [5, 0, 0], [0.3, 0.3])
check("f7 fabrik unreachable honest", not fab_far["converged"] and not fab_far["reachable"]
      and fab_far["error"] > 1, "error=%.3f" % fab_far["error"])
tb = addon.solve_two_bone([0, 0, 0], [0.3, 0, 0], [0.3, 0.3, 0], [0.3, -0.3, 0], 0.3, 0.3)
check("f7 two-bone reaches target", addon.math.dist(tb["end_pos"], [0.3, 0.3, 0]) < 0.001
      and tb["reachable"], "elbow=%.1f" % tb["elbow_angle_deg"])
mt = addon.solve_multi_target([
    {"name": "arm_L", "points": [[0, 0, 0], [0.3, 0, 0], [0.6, 0, 0]], "lengths": [0.3, 0.3],
     "target": [0.3, 0.3, 0], "weight": 1, "priority": 2},
    {"name": "arm_R", "points": [[0, 0, 0], [0.3, 0, 0], [0.6, 0, 0]], "lengths": [0.3, 0.3],
     "target": [0.5, 0.1, 0], "weight": 0.5, "priority": 1},
])
check("f7 multi-target priority order + weight blend",
      mt["solved_order"] == ["arm_L", "arm_R"] and mt["results"][0]["converged"]
      and mt["results"][1]["error"] > 0.05,
      "order=%s errors=%.3f/%.3f" % (mt["solved_order"], mt["results"][0]["error"], mt["results"][1]["error"]))

# 45: auto pole + flip
pole = addon.auto_pole_placement([0, 0, 0], [0.3, 0.1, 0], [0.6, 0, 0])
check("f7 auto pole on bend side", pole["pole_pos"][1] > 0.1 and pole["distance"] > 0,
      "pole=%s" % ([round(v, 3) for v in pole["pole_pos"]],))
pa = addon.pole_angle([0, 0, 0], [0.3, 0.1, 0], [0.6, 0, 0], pole["pole_pos"])
check("f7 pole angle ~0 on bend side", pa["angle_deg"] < 1, "angle=%.2f" % pa["angle_deg"])
flip = addon.detect_pole_flip([0.3, 0.5, 0], [0.3, -0.5, 0], [0, 0, 0], [0.6, 0, 0])
check("f7 pole flip detected", flip["flipped"] and flip["dot"] < 0, "dot=%.2f" % flip["dot"])
fixed = addon.correct_pole_flip([0.3, -0.5, 0], [0, 0, 0], [0.6, 0, 0], [0.3, 0.5, 0])
check("f7 pole flip corrected back", fixed["corrected"] and fixed["pole_pos"][1] > 0,
      "pole=%s" % ([round(v, 3) for v in fixed["pole_pos"]],))

# 46: joint limits
check("f7 clamp elbow 200 -> 180", addon.clamp_elbow_angle(200)["angle_deg"] == 180)
check("f7 clamp elbow 10 -> 35", addon.clamp_elbow_angle(10)["angle_deg"] == 35)
check("f7 clamp elbow 90 unchanged", addon.clamp_elbow_angle(90)["within_limits"])
check("f7 clamp knee 10 -> 45", addon.clamp_knee_angle(10)["angle_deg"] == 45)
check("f7 clamp wrist 100 -> 70", addon.clamp_wrist_angle(100)["angle_deg"] == 70)
check("f7 clamp ankle -60 -> -45", addon.clamp_ankle_angle(-60)["angle_deg"] == -45)
check("f7 clamp bend elbow 200 -> 145", addon.clamp_joint_bend("elbow", 200)["bend_deg"] == 145)
lim = addon.apply_joint_limits_to_chain([[0, 0, 0], [0.3, 0, 0], [0.05, 0.02, 0]], "elbow")
check("f7 apply joint limits clamps bend <= 145",
      lim["clamped"] and lim["bend_deg"] <= 145.001,
      "bend=%.2f clamped=%s" % (lim["bend_deg"], lim["clamped"]))

# 47: spine / spline / tail / ground / plant foot
spine = addon.solve_spine_ik([[0, 0, 0], [0, 0.2, 0], [0, 0.4, 0], [0, 0.6, 0]],
                             [0.3, 0.5, 0], [0.2, 0.2, 0.2], max_bend_deg=15)
check("f7 spine ik bend capped", spine["max_bend_deg"] <= 15.5,
      "maxBend=%.2f error=%.4f" % (spine["max_bend_deg"], spine["error"]))
spl = addon.solve_spline_ik([[0, 0, 0], [0.2, 0, 0], [0.4, 0, 0], [0.6, 0, 0]],
                            [[0, 0, 0], [0.2, 0.1, 0], [0.4, 0, 0], [0.6, 0.1, 0]],
                            [0.2, 0.2, 0.2])
check("f7 spline ik on curve, drift small", spl["max_length_drift_m"] < 0.02
      and spl["curve_length_m"] > 0.6,
      "drift=%.4f curve=%.3f" % (spl["max_length_drift_m"], spl["curve_length_m"]))
tail = addon.solve_tail_ik([[0, 0, 0], [0.2, 0, 0], [0.4, 0, 0], [0.6, 0, 0]],
                           [0.5, 0.2, 0], [0.2, 0.2, 0.2], wave_amp=0.02)
check("f7 tail ik reaches target", tail["converged"] and tail["error"] < 0.001,
      "error=%.5f" % tail["error"])
ground = addon.solve_ground_contact_ik([[0, 1, 0], [0, 0.5, 0], [0, 0, 0]],
                                       [0.3, -0.2, 0], [0.7, 0.7], ground_y=0.0)
check("f7 ground contact clamps foot to y=0", ground["contact"]
      and abs(ground["points"][-1][1]) < 0.001,  # FABRIK tolerance 0.001, như web 47
      "end=%s" % ([round(v, 4) for v in ground["points"][-1]],))
plant = addon.plant_foot(
    [{"time": 0.0, "pos": [0.0, 0.03, 0]}, {"time": 0.1, "pos": [0.05, 0.03, 0]},
     {"time": 0.2, "pos": [0.1, 0.03, 0]}, {"time": 0.3, "pos": [0.15, 0.03, 0]}],
    [[0.0, 0.3]])
check("f7 plant foot slide -> 0", plant["slide_before_m"] > 0.04
      and plant["slide_after_m"] < 1e-9,
      "slide %.3f -> %.5f" % (plant["slide_before_m"], plant["slide_after_m"]))

# 55: jitter / one-euro / median
noisy = [0, 5, -4, 6, -5, 4, -3, 5, -4, 3, 0, 1, 0, -1, 0]
med = addon.median_filter([0, 0, 10, 0, 0], 3)
check("f7 median filter kills spike", med == [0, 0, 0, 0, 0], str(med))
jitter_clip = {"name": "J", "fps": 30, "tracks": {
    "upperArm_L": {"times": [i / 30 for i in range(len(noisy))],
                   "rotationsDeg": [[v, 0, 0] for v in noisy]}}}
before = addon.measure_jitter(jitter_clip)
cleaned = addon.remove_jitter_clip(jitter_clip, method="one-euro")
check("f7 one-euro reduces jitter", before["mean_step_deg"] > 2
      and cleaned["after"]["mean_step_deg"] < before["mean_step_deg"]
      and cleaned["reduction_pct"] > 20,
      "%.2f -> %.2f deg (-%.1f%%)" % (before["mean_step_deg"], cleaned["after"]["mean_step_deg"], cleaned["reduction_pct"]))
check("f7 remove_jitter does not mutate input",
      jitter_clip["tracks"]["upperArm_L"]["rotationsDeg"][1] == [5, 0, 0])
cleaned_m = addon.remove_jitter_clip(jitter_clip, method="median")
check("f7 median jitter reduces too",
      cleaned_m["after"]["mean_step_deg"] < before["mean_step_deg"])

# 54: text-to-anim (procedural)
ana = addon.analyze_text_prompt("nhân vật múa thật đẹp")
check("f7 text prompt múa -> Dance", ana["matched"] and ana["clip_name"] == "Dance", str(ana))
built = addon.build_text_clip_json("múa", profile_id="human")
check("f7 build Dance clip 2.4s procedural", built["clip"]["name"] == "Dance"
      and built["clip"]["duration"] == 2.4 and built["procedural"]
      and "hips" in built["clip"]["tracks"] and built["clip"]["tracks"]["hips"]["positions"],
      "tracks=%d" % len(built["clip"]["tracks"]))
built_kick = addon.build_text_clip_json("đá cao", profile_id="human")
check("f7 build Kick clip 0.9s", built_kick["clip"]["name"] == "Kick"
      and built_kick["clip"]["duration"] == 0.9)
expect_raises("f7 unknown prompt raises", ValueError,
              addon.build_text_clip_json, "xyzzy plugh")

# 53: mocap landmark parse + joint frames -> clip
def _lm(x, y, z=0.0, vis=1.0):
    return {"x": x, "y": y, "z": z, "visibility": vis, "presence": vis}


def _make_landmarks(elbow=(0.30, 0.35), wrist=(0.20, 0.35)):
    lm = [_lm(0.5, 0.5)] * 33
    vals = {
        "nose": (0.50, 0.20), "left_eye": (0.47, 0.18), "right_eye": (0.53, 0.18),
        "left_shoulder": (0.40, 0.35), "right_shoulder": (0.60, 0.35),
        "left_elbow": elbow, "right_elbow": (0.70, 0.35),
        "left_wrist": wrist, "right_wrist": (0.80, 0.35),
        "left_hip": (0.45, 0.60), "right_hip": (0.55, 0.60),
        "left_knee": (0.45, 0.80), "right_knee": (0.55, 0.80),
        "left_ankle": (0.45, 0.95), "right_ankle": (0.55, 0.95),
        "left_heel": (0.45, 0.97), "right_heel": (0.55, 0.97),
        "left_foot_index": (0.45, 0.99), "right_foot_index": (0.55, 0.99),
    }
    for name, (x, y) in vals.items():
        lm[addon.POSE_LANDMARKS_22.index(name)] = _lm(x, y)
    return lm


lm1 = _make_landmarks()
j1 = addon.landmarks_to_joints(lm1)
check("f7 landmarks -> joints (metres)", j1["available"]
      and j1["mean_confidence"] == 1.0 and abs(j1["joints"]["hips"][0]) < 1e-9
      and j1["scale_m_per_px"] > 0,
      "hips=%s scale=%s" % ([round(v, 3) for v in j1["joints"]["hips"]], j1["scale_m_per_px"]))
check("f7 landmarks need 33", not addon.analyze_landmark_confidence(lm1[:10])["available"])
lm2 = _make_landmarks(elbow=(0.35, 0.25), wrist=(0.30, 0.15))
j2 = addon.landmarks_to_joints(lm2)
frames = [{"time": 0.0, "joints": j1["joints"]}, {"time": 1 / 30, "joints": j2["joints"]}]
mc = addon.joint_frames_to_clip(frames, addon.HUMAN_PROFILE, fps=30, name="MocapClip")
check("f7 joint frames -> clip", "upperArm_L" in mc["clip"]["tracks"]
      and len(mc["clip"]["tracks"]["hips"]["positions"]) == 2
      and mc["travel_m"]["upperArm_L"] > 0.01
      and mc["clip"]["mocap"] is True,
      "tracks=%d travel upperArm_L=%.3fm" % (len(mc["clip"]["tracks"]), mc["travel_m"]["upperArm_L"]))
check("f7 joint frames clip rotations finite",
      all(math.isfinite(v) for tr in mc["clip"]["tracks"].values()
          for r in tr["rotationsDeg"] for v in r))
rec = addon.recover_missing_joints([
    {"time": 0.0, "joints": {"wrist_L": [0.2, 1.0, 0]}, "confidences": {"wrist_L": 1.0}},
    {"time": 0.1, "joints": {"wrist_L": None}, "confidences": {"wrist_L": 0.0}},
    {"time": 0.2, "joints": {"wrist_L": [0.4, 1.0, 0]}, "confidences": {"wrist_L": 1.0}},
])
check("f7 recover missing joint interpolates", rec["recovered"] == 1
      and abs(rec["frames"][1]["joints"]["wrist_L"][0] - 0.3) < 1e-9
      and rec["frames"][1]["joints"]["wrist_L"][1:] == [1.0, 0],
      "recovered=%d" % rec["recovered"])

# FBX report (pure, mirrors web 61)
fbx_rep = addon.export_fbx_report(addon.HUMAN_PROFILE, [GOOD_CLIP])
check("f7 export_fbx_report no evidence -> available False",
      fbx_rep["available"] is False and fbx_rep["intermediate"]["bones"] == 21)
fbx_ok = addon.export_fbx_report(addon.HUMAN_PROFILE, [GOOD_CLIP],
                                 {"fbx_bytes": 999, "magic_ok": True, "validated": True})
check("f7 export_fbx_report with evidence -> available True", fbx_ok["available"] is True)

# F.7b Blender-only functions must fail loudly without bpy
expect_raises("f7b apply_multi_target_ik needs bpy", RuntimeError,
              addon.apply_multi_target_ik, None, addon.HUMAN_PROFILE)
expect_raises("f7b auto_place_pole_targets needs bpy", RuntimeError,
              addon.auto_place_pole_targets, None, addon.HUMAN_PROFILE)
expect_raises("f7b set_joint_limit_constraints needs bpy", RuntimeError,
              addon.set_joint_limit_constraints, None, "lowerArm_L", "elbow")
expect_raises("f7b apply_spine_ik needs bpy", RuntimeError,
              addon.apply_spine_ik, None, ["hips", "spine", "chest"])
expect_raises("f7b apply_spline_ik needs bpy", RuntimeError,
              addon.apply_spline_ik, None, ["tail_1", "tail_2"], None)
expect_raises("f7b apply_tail_ik needs bpy", RuntimeError,
              addon.apply_tail_ik, None, ["tail_1", "tail_2", "tail_3"])
expect_raises("f7b apply_ground_contact needs bpy", RuntimeError,
              addon.apply_ground_contact, None, "foot_L", 0.0)
expect_raises("f7b create_action_from_text_prompt needs bpy", RuntimeError,
              addon.create_action_from_text_prompt, None, "múa")
expect_raises("f7b create_action_from_mocap_joints needs bpy", RuntimeError,
              addon.create_action_from_mocap_joints, None, [])

print("%d passed, %d failed" % (PASSED, FAILED))
sys.exit(1 if FAILED else 0)
