# RIGA 2.1 — tests/test-25-f.py (group F)
# Pure-python tests for js/riga2/25-blender-addon.py. Runs with plain python3,
# no Blender needed (the addon imports bpy inside try/except, so HAS_BPY is
# False here and every Blender-only function must raise RuntimeError).
#   python3 tests/test-25-f.py
# Prints "PASS name" / "FAIL name — detail" per test and a final
# "N passed, M failed" line. Exit code 1 when any test fails.

import importlib.util
import json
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

print("%d passed, %d failed" % (PASSED, FAILED))
sys.exit(1 if FAILED else 0)
