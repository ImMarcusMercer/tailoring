import bpy
import json
import os
import sys

args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
root = os.path.abspath(args[0] if args else os.path.join(os.getcwd(), "public", "assets", "3d"))
glb_root = os.path.join(root, "glb")
failures = []

for filename in sorted(name for name in os.listdir(glb_root) if name.endswith(".glb")):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(glb_root, filename))
    objects = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    if not objects:
        failures.append(f"{filename}: no mesh objects")
        continue
    if not any(obj.data.uv_layers for obj in objects):
        failures.append(f"{filename}: no UV layers")
    if filename.startswith("garment_"):
        panel_names = {obj.name for obj in objects}
        category = filename.split("_")[1]
        required = {"Print_Left_Leg"} if category == "pants" else {"Print_Front", "Print_Back"}
        if not required.issubset(panel_names):
            failures.append(f"{filename}: missing print panel(s) {sorted(required - panel_names)}")

manifest = json.load(open(os.path.join(root, "manifest.json"), encoding="utf-8"))
if len(manifest["mannequins"]) != 12 or len(manifest["garments"]) != 84:
    failures.append("manifest coverage mismatch")

if failures:
    print("VALIDATION_FAILED")
    print("\n".join(failures))
    sys.exit(1)
print(f"VALIDATION_OK files={len(os.listdir(glb_root))} mannequins={len(manifest['mannequins'])} garments={len(manifest['garments'])}")
