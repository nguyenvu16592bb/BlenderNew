# RIGA 2.1 — tests/blender-smoke.py (group F)
# Blender-side smoke test for js/riga2/25-blender-addon.py. Run ONLY inside
# Blender 5.1 headless:
#   blender --background --python tests/blender-smoke.py
# It loads the addon via importlib (no install), builds a human rig, makes a
# subdivided test mesh, runs automatic weights / B-Bone / twist / drivers /
# clip-JSON action / NLA / bake / export GLB+FBX+OBJ, and writes a JSON
# summary to /tmp/riga21-smoke.json. It does NOT modify the addon file and
# does NOT push anything anywhere. Exit code 0 when every hard check passes.

import importlib.util
import json
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
ADDON_PATH = os.path.join(HERE, "..", "js", "riga2", "25-blender-addon.py")
OUT_JSON = "/tmp/riga21-smoke.json"
OUT_BLEND = "/tmp/riga21-test.blend"

spec = importlib.util.spec_from_file_location("riga2_25_smoke", ADDON_PATH)
addon = importlib.util.module_from_spec(spec)
spec.loader.exec_module(addon)

results = {}
failures = []


def note(key, value):
    results[key] = value
    print("SMOKE %s = %s" % (key, value))


def hard(key, cond, detail=""):
    note(key, "PASS" if cond else "FAIL %s" % detail)
    if not cond:
        failures.append(key)


# --- 0. version -------------------------------------------------------------
ver = addon.get_blender_version()
note("blender_version", ver["version_string"])
hard("has_bpy", ver["has_bpy"] is True)
conn = addon.connection_status()
note("connection", conn)

# --- 1. build human rig -----------------------------------------------------
built = addon.build_rig("human", with_idle=True)
arm = built["armature"]
note("armature", arm.name)
hard("bones_21", len(arm.data.bones) == 21, str(len(arm.data.bones)))
hard("ik_chains_4", len(built["ik"]) == 4, str(len(built["ik"])))
hard("idle_action", built["action"] is not None and "Idle" in built["action"].name)
hard("IK_FK_prop", "IK_FK" in arm and abs(arm["IK_FK"] - 1.0) < 1e-6)

# --- 2. per-chain IK/FK switch + collections + B-Bone + twist ---------------
switch = addon.setup_ik_fk_switch(arm, built["ik"], per_chain=True)
note("per_chain_switch", switch)
hard("per_chain_4", len(switch["per_chain"]) == 4)
colls = addon.create_bone_collections(arm, addon.HUMAN_PROFILE)
note("bone_collections", colls["collections"])
hard("collections_ge_5", len(colls["collections"]) >= 5)
bb = addon.set_bbone(arm, "spine", segments=4, ease_in=0.3, ease_out=0.3)
note("bbone_spine", bb)
hard("bbone_segments_4", arm.data.bones["spine"].bbone_segments == 4)
twist = addon.create_twist_bones(arm, "lowerArm_L", count=2)
note("twist_bones", twist)
hard("bones_23_after_twist", len(arm.data.bones) == 23, str(len(arm.data.bones)))
ik_cfg = addon.configure_ik(arm, addon.HUMAN_PROFILE, "leg_L",
                            iterations=100, use_stretch=True)
note("ik_config_leg_L", ik_cfg)
hard("ik_iterations_100", ik_cfg["iterations"] == 100)
fk = addon.configure_fk(arm, 0.0)
note("fk_config", fk)
hard("fk_IK_FK_0", fk["IK_FK"] == 0.0)
hard("fk_influences_0",
     all(v == 0.0 for v in fk["ik_influences"].values()), str(fk))
addon.configure_fk(arm, 1.0)  # back to IK for the rest of the test

# --- 3. inspection / mapping / validation ------------------------------------
insp = addon.inspect_armature(arm)
note("inspect", {"bones": insp["bones"], "missing": insp["missing_parents"],
                 "duplicates": insp["duplicates"], "zero": insp["zero_length"]})
hard("inspect_no_errors", not insp["missing_parents"] and not insp["duplicates"]
     and not insp["zero_length"])
mapping = addon.map_bone_names_blender(arm)
note("bone_mapping", {"mapped": len(mapping["mapped"]),
                      "unmapped": mapping["unmapped"]})
hard("mapping_unmapped_only_twist",
     mapping["unmapped"] == ["lowerArm_L_twist_1", "lowerArm_L_twist_2"],
     str(mapping["unmapped"]))
cons = addon.inspect_constraints(arm)
ik_total = sum(1 for items in cons.values() for c in items if c["type"] == "IK")
note("ik_constraints_total", ik_total)
hard("ik_constraints_4", ik_total == 4)
val = addon.validate_rig(arm, addon.HUMAN_PROFILE)
note("validate_rig", val)
hard("validate_rig_ok", val["ok"] is True, str(val["errors"]))
hard("validate_drivers_4", val["drivers"] == 4, str(val["drivers"]))

# --- 4. test mesh + material + texture ---------------------------------------
bpy.ops.object.select_all(action="DESELECT")
bpy.ops.mesh.primitive_cube_add(size=2.0, location=(0.0, 0.0, 0.95))
mesh = bpy.context.active_object
mesh.name = "RIGA2_TestMesh"
mesh.scale = (0.58, 0.23, 0.48)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.subdivide(number_cuts=8)
bpy.ops.object.mode_set(mode="OBJECT")
note("mesh_vertices", len(mesh.data.vertices))
hard("mesh_dense", len(mesh.data.vertices) > 400, str(len(mesh.data.vertices)))
img = bpy.data.images.new("RIGA2_TestTex", 64, 64)
pixels = []
for y in range(64):
    for x in range(64):
        v = (x + y) / 128.0
        pixels.extend([v, 0.2, 0.8, 1.0])
img.pixels = pixels
mat = bpy.data.materials.new("RIGA2_TestMat")
mat.use_nodes = True
bsdf = mat.node_tree.nodes["Principled BSDF"]
tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
tex.image = img
mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
mesh.data.materials.append(mat)
note("material_texture", {"materials": len(mesh.data.materials),
                          "images": len(bpy.data.images)})

# --- 5. weights ---------------------------------------------------------------
wp = addon.setup_weight_paint(mesh, arm)
note("weight_paint_setup", {"groups": wp["group_count"],
                            "created": len(wp["groups_created"])})
hard("weight_groups_23", wp["group_count"] == 23, str(wp["group_count"]))
w = addon.apply_automatic_weights(mesh, arm)
note("automatic_weights", w)
hard("auto_weights_some_weighted",
     w["unweighted_vertices"] < w["vertices"], str(w))
norm = addon.normalize_weights_all(mesh)
note("normalize_weights", norm)
hard("normalize_all_weighted",
     norm["vertices_normalized"] == norm["vertices_total"], str(norm))
mir = addon.mirror_weights(mesh)
note("mirror_weights", {"mirrored": len(mir["mirrored"]), "groups": mir["mirrored"]})
hard("mirror_has_R_groups", len(mir["mirrored"]) >= 5, str(mir["mirrored"]))

# --- 6. shape keys (manual + corrective) --------------------------------------
mesh.shape_key_add(name="Basis")
smile = mesh.shape_key_add(name="Smile_Test")
for i in range(0, len(smile.data), 7):
    co = smile.data[i].co
    smile.data[i].co = (co.x, co.y, co.z + 0.02)
note("manual_shape_keys", len(mesh.data.shape_keys.key_blocks))
corr = addon.create_corrective_shape_key(
    mesh, arm, {"upperArm_L": (30, 0, 0)}, name="Corrective_ArmRaise")
note("corrective_shape_key", corr)
hard("shape_keys_ge_3", len(mesh.data.shape_keys.key_blocks) >= 3,
     str(len(mesh.data.shape_keys.key_blocks)))
hard("armature_modifier_kept_after_corrective",
     any(m.type == "ARMATURE" for m in mesh.modifiers),
     str([m.type for m in mesh.modifiers]))

# --- 7. extended drivers -------------------------------------------------------
foot = addon.add_foot_roll_driver(arm, "foot_L")
note("foot_roll_driver", foot)
hard("foot_roll_ok", foot["bone"] == "foot_L")
finger = addon.add_finger_curl_driver(arm, ["finger_L", "finger_R"])
note("finger_curl_driver", finger)
hard("finger_curl_skipped_honestly", finger.get("skipped") is True)
facial = addon.add_facial_driver(arm, "jaw")
note("facial_driver_human", facial)
hard("facial_skipped_honestly", facial.get("skipped") is True)

# --- 8. clip JSON action + NLA + bake ------------------------------------------
clip = {"name": "Walk_Test", "fps": 30, "tracks": {
    "upperArm_L": {"times": [0, 0.5, 1.0],
                   "rotationsDeg": [[0, 0, 0], [12, 0, 0], [0, 0, 0]]},
    "upperArm_R": {"times": [0, 0.5, 1.0],
                   "rotationsDeg": [[0, 0, 0], [-12, 0, 0], [0, 0, 0]]},
    "upperLeg_L": {"times": [0, 0.5, 1.0],
                   "rotationsDeg": [[0, 0, 0], [-18, 0, 0], [0, 0, 0]]},
    "upperLeg_R": {"times": [0, 0.5, 1.0],
                   "rotationsDeg": [[0, 0, 0], [18, 0, 0], [0, 0, 0]]},
    "pelvis": {"times": [0, 0.5, 1.0],
               "rotationsDeg": [[0, 0, 0], [0, 0, 4], [0, 0, 0]]}}}
act = addon.create_action_from_clip_json(arm, clip)
note("clip_action", act)
hard("clip_mapped_5", len(act["mapped"]) == 5, str(act))  # pelvis -> hips alias
hard("clip_unmapped_0", act["unmapped"] == [], str(act["unmapped"]))
nla1 = addon.push_action_to_nla(arm, bpy.data.actions[built["action"].name], "Idle")
nla2 = addon.push_action_to_nla(arm, bpy.data.actions[act["action"]], "Walk_Test")
note("nla_strips", [nla1, nla2])
baked = addon.bake_action(arm, 1, bpy.context.scene.frame_end or 31)
note("baked_action", baked)
hard("bake_produced_action", baked["action"] is not None, str(baked))

# --- 9. export GLB + FBX + OBJ -------------------------------------------------
glb = addon.export_character(arm, "/tmp/riga21-test.glb", "glb",
                             clips=["RIGA2_human_Idle_procedural", act["action"]])
fbx = addon.export_character(arm, "/tmp/riga21-test.fbx", "fbx",
                             clips=["RIGA2_human_Idle_procedural", act["action"]])
obj = addon.export_character(arm, "/tmp/riga21-test.obj", "obj")
note("export_glb", glb)
note("export_fbx", fbx)
note("export_obj", obj)
hard("glb_valid", addon.validate_export_file("/tmp/riga21-test.glb", "glb")["ok"])
hard("fbx_valid", addon.validate_export_file("/tmp/riga21-test.fbx", "fbx")["ok"])
hard("obj_valid", addon.validate_export_file("/tmp/riga21-test.obj", "obj")["ok"])
hard("glb_nonempty", glb["bytes"] > 10000, str(glb["bytes"]))
hard("fbx_nonempty", fbx["bytes"] > 10000, str(fbx["bytes"]))

# --- 10. Rigify (honest check) -------------------------------------------------
rigify = addon.rigify_setup()
note("rigify", rigify)
hard("rigify_not_available_unenabled", rigify["available"] is False)
hard("rigify_reason_vietnamese", "Rigify" in rigify["reason"])

# --- 11. save .blend + summary --------------------------------------------------
bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
note("saved_blend", OUT_BLEND)
note("saved_blend_bytes", os.path.getsize(OUT_BLEND))
results["failures"] = failures
results["smoke_ok"] = len(failures) == 0
with open(OUT_JSON, "w", encoding="utf-8") as fh:
    json.dump(results, fh, indent=2, ensure_ascii=False, default=str)
print("RIGA21-SMOKE " + json.dumps(results, default=str, ensure_ascii=False))
if failures:
    print("SMOKE FAILURES: %s" % failures)
    sys.exit(1)
print("SMOKE ALL PASS")
