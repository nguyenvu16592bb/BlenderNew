# RIGA 2.1 — tests/blender-reimport.py (group F)
# Re-import verification: run in a FRESH Blender headless process per file
# (argv[0] = path to import, argv[1] = out JSON). Counts what actually
# survived the round-trip: bones / meshes / vertex groups / shape keys /
# materials / images / actions. Usage:
#   blender --background --python tests/blender-reimport.py -- <file> <out.json>
import json
import os
import sys

import bpy

argv = sys.argv[sys.argv.index("--") + 1:]
path, out_json = argv[0], argv[1]

# Load the addon only for its import_character() (path resolved from here).
HERE = os.path.dirname(os.path.abspath(__file__))
ADDON_PATH = os.path.join(HERE, "..", "js", "riga2", "25-blender-addon.py")
import importlib.util
spec = importlib.util.spec_from_file_location("riga2_25_reimport", ADDON_PATH)
addon = importlib.util.module_from_spec(spec)
spec.loader.exec_module(addon)

report = addon.import_character(path)
detail = {"bones": 0, "meshes": 0, "vertex_groups": 0, "shape_keys": 0,
          "materials": 0, "images": 0, "actions": 0,
          "action_names": [a.name for a in bpy.data.actions]}
imported_names = set(report["objects"])
for obj in bpy.context.scene.objects:
    if obj.name not in imported_names:
        continue
    if obj.type == "ARMATURE":
        detail["bones"] += len(obj.data.bones)
    elif obj.type == "MESH":
        detail["meshes"] += 1
        detail["vertex_groups"] += len(obj.vertex_groups)
        if obj.data.shape_keys is not None:
            detail["shape_keys"] += max(0, len(obj.data.shape_keys.key_blocks) - 1)
        detail["materials"] += len(obj.data.materials)
detail["images"] = report["textures"]
detail["actions"] = report["clips"]
detail["import_report"] = report
with open(out_json, "w", encoding="utf-8") as fh:
    json.dump(detail, fh, indent=2, ensure_ascii=False, default=str)
print("RIGA21-REIMPORT " + json.dumps(detail, default=str, ensure_ascii=False))
