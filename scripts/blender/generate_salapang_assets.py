import bpy
import json
import math
import os
import sys
from mathutils import Vector


SIZES = ["XS", "S", "M", "L", "XL", "XXL"]
CATEGORIES = ["Dress Shirt", "Polo", "T-Shirt", "Jersey", "Blazer", "Pants", "Dress"]
SIZE_FACTORS = {"XS": 0.90, "S": 0.95, "M": 1.0, "L": 1.06, "XL": 1.13, "XXL": 1.21}


def output_root():
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    return os.path.abspath(args[0] if args else os.path.join(os.getcwd(), "public", "assets", "3d"))


ROOT = output_root()
GLB_ROOT = os.path.join(ROOT, "glb")
SOURCE_ROOT = os.path.join(ROOT, "sources")
os.makedirs(GLB_ROOT, exist_ok=True)
os.makedirs(SOURCE_ROOT, exist_ok=True)


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    # Keep shared materials alive between exports. Blender invalidates Python
    # references when a datablock is removed, while the generator intentionally
    # reuses the material objects for every size/category variant.
    for datablocks in (bpy.data.meshes, bpy.data.curves, bpy.data.cameras, bpy.data.lights):
        for block in list(datablocks):
            if block.users == 0:
                datablocks.remove(block)


def material(name, color, roughness=0.78, metallic=0.0):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1.0)
    mat.use_nodes = True
    principled = mat.node_tree.nodes.get("Principled BSDF")
    principled.inputs["Base Color"].default_value = (*color, 1.0)
    principled.inputs["Roughness"].default_value = roughness
    principled.inputs["Metallic"].default_value = metallic
    return mat


BODY = material("MANNEQUIN_MATTE", (0.34, 0.38, 0.42), 0.92)
GARMENT = material("GARMENT_FABRIC", (0.12, 0.27, 0.34), 0.94)
TRIM = material("GARMENT_TRIM", (0.04, 0.055, 0.07), 0.55)
PRINT_FRONT = material("PRINT_FRONT", (0.12, 0.27, 0.34), 0.94)
PRINT_BACK = material("PRINT_BACK", (0.12, 0.27, 0.34), 0.94)
FLOOR = material("DISPLAY_FLOOR", (0.06, 0.07, 0.09), 0.9)


def smooth(obj):
    if obj.type == "MESH":
        for poly in obj.data.polygons:
            poly.use_smooth = True
    return obj


def uv_sphere(name, location, scale, mat=BODY):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    return smooth(obj)


def capsule(name, location, radius, depth, mat=BODY, vertices=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat)
    bevel = obj.modifiers.new("Soft edges", "BEVEL")
    bevel.width = min(radius * 0.22, 0.08)
    bevel.segments = 3
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    return smooth(obj)


def rounded_box(name, location, scale, mat=GARMENT, bevel=0.08):
    bpy.ops.mesh.primitive_cube_add(location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    modifier = obj.modifiers.new("Garment seams", "BEVEL")
    modifier.width = bevel
    modifier.segments = 3
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    return obj


def mannequin(gender, size):
    factor = SIZE_FACTORS[size]
    female = gender == "female"
    shoulder = (0.43 if female else 0.49) * factor
    chest = (0.42 if female else 0.46) * factor
    waist = (0.34 if female else 0.38) * factor
    hip = (0.45 if female else 0.40) * factor
    height = (1.67 if female else 1.78) * factor
    torso_height = height * 0.42
    leg_height = height * 0.46
    neck_z = leg_height + torso_height + 0.06
    uv_sphere("Body_Head", (0, neck_z + 0.19 * factor, 0), (0.16 * factor, 0.21 * factor, 0.16 * factor))
    capsule("Body_Neck", (0, neck_z, 0), 0.09 * factor, 0.16 * factor)
    torso = rounded_box("Body_Torso", (0, leg_height + torso_height * 0.48, 0), (shoulder, torso_height * 0.48, chest), BODY, 0.12)
    torso.scale.x = 1.0
    uv_sphere("Body_Hips", (0, leg_height + 0.12 * factor, 0), (hip, 0.17 * factor, 0.28 * factor))
    for side in (-1, 1):
        capsule("Body_Arm_L" if side < 0 else "Body_Arm_R", (side * (shoulder + 0.13 * factor), leg_height + torso_height * 0.52, 0), 0.075 * factor, torso_height * 0.82)
        bpy.context.object.rotation_euler[1] = side * math.radians(-8)
        capsule("Body_Leg_L" if side < 0 else "Body_Leg_R", (side * 0.13 * factor, leg_height * 0.48, 0), 0.105 * factor, leg_height)
    return height


def print_panel(name, front=True, width=0.7, height=0.95, z=0.37, y=1.18):
    # A named UV panel is intentionally separate from the cloth mesh so the web renderer
    # can replace its material map without changing garment construction geometry.
    bpy.ops.mesh.primitive_plane_add(size=2, location=(0, y, z if front else -z), rotation=(math.radians(90), 0, 0 if front else math.radians(180)))
    panel = bpy.context.object
    panel.name = name
    panel.scale = (width, height, 1)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    panel.data.materials.append(PRINT_FRONT if front else PRINT_BACK)
    panel["print_panel"] = "front" if front else "back"
    panel["uv_layout_version"] = "salapang-template-v1"
    return panel


def garment(category, gender, size):
    factor = SIZE_FACTORS[size]
    female = gender == "female"
    height = mannequin(gender, size)
    chest = (0.46 if not female else 0.43) * factor
    shoulder = (0.49 if not female else 0.44) * factor
    waist = (0.38 if not female else 0.35) * factor
    hip = (0.45 if female else 0.40) * factor
    top_z = height * 0.84
    hem_z = height * 0.47
    sleeve_length = 0.34 if category in ("T-Shirt", "Polo", "Jersey") else 0.58
    if category == "Dress":
        rounded_box("Garment_Dress", (0, height * 0.57, 0), (hip * 1.08, height * 0.30, chest * 0.78), GARMENT, 0.12)
        print_panel("Print_Front", True, hip * 0.92, height * 0.42, chest * 0.82, height * 0.57)
        print_panel("Print_Back", False, hip * 0.92, height * 0.42, chest * 0.82, height * 0.57)
    elif category == "Pants":
        for side in (-1, 1):
            rounded_box("Garment_Pants_L" if side < 0 else "Garment_Pants_R", (side * 0.18 * factor, height * 0.28, 0), (0.19 * factor, height * 0.26, hip * 0.54), GARMENT, 0.06)
        rounded_box("Garment_Waist", (0, height * 0.52, 0), (hip * 0.9, 0.08, chest * 0.6), TRIM, 0.04)
        print_panel("Print_Left_Leg", True, 0.38, 0.48, chest * 0.57, height * 0.28)
    else:
        body_width = shoulder if category == "Blazer" else chest
        rounded_box("Garment_Torso", (0, (top_z + hem_z) * 0.5, 0), (body_width * 1.04, (top_z - hem_z) * 0.5, chest * 1.02), GARMENT, 0.09)
        for side in (-1, 1):
            rounded_box("Garment_Sleeve_L" if side < 0 else "Garment_Sleeve_R", (side * (body_width + sleeve_length * 0.33), top_z - sleeve_length * 0.34, 0), (sleeve_length * 0.33, sleeve_length * 0.34, 0.13 * factor), GARMENT, 0.07)
        rounded_box("Garment_Hem", (0, hem_z, 0), (body_width * 1.04, 0.045, chest * 1.02), TRIM, 0.025)
        if category in ("Polo", "Dress Shirt", "Blazer"):
            rounded_box("Garment_Collar", (0, top_z + 0.02, chest * 1.01), (body_width * 0.42, 0.06, 0.06), TRIM, 0.025)
        if category == "Blazer":
            rounded_box("Garment_Lapel", (0, top_z - 0.18, chest * 1.01), (body_width * 0.12, 0.22, 0.04), TRIM, 0.02)
        if category == "Jersey":
            rounded_box("Garment_Number_Band", (0, hem_z + 0.2, chest * 1.01), (body_width * 0.6, 0.035, 0.035), TRIM, 0.015)
        print_panel("Print_Front", True, body_width * 0.9, max(0.25, (top_z - hem_z) * 0.78), chest * 1.03, (top_z + hem_z) * 0.5)
        print_panel("Print_Back", False, body_width * 0.9, max(0.25, (top_z - hem_z) * 0.78), chest * 1.03, (top_z + hem_z) * 0.5)
    return height


def add_floor():
    bpy.ops.mesh.primitive_plane_add(size=8, location=(0, 0, 0))
    floor = bpy.context.object
    floor.name = "Display_Floor"
    floor.data.materials.append(FLOOR)


def export_glb(path):
    bpy.ops.object.select_all(action="SELECT")
    bpy.context.view_layer.objects.active = bpy.context.selected_objects[0] if bpy.context.selected_objects else None
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
        export_apply=True,
    )


def build():
    manifest = {
        "version": "salapang-3d-v1",
        "units": "meters",
        "coordinate_system": "Y-up; front is +Z; floor is Y=0",
        "sizes": SIZES,
        "genders": ["male", "female"],
        "categories": CATEGORIES,
        "mannequins": [],
        "garments": [],
        "uv_panels": ["front", "back", "left_leg"],
        "notes": ["Procedural display assets are illustrative and require shop fit validation before manufacturing claims."],
    }
    for gender in ("male", "female"):
        for size in SIZES:
            clear_scene()
            add_floor()
            mannequin(gender, size)
            filename = f"mannequin_{gender}_{size}.glb"
            export_glb(os.path.join(GLB_ROOT, filename))
            manifest["mannequins"].append({"gender": gender, "size": size, "path": f"/assets/3d/glb/{filename}"})
    for category in CATEGORIES:
        for gender in ("male", "female"):
            for size in SIZES:
                clear_scene()
                add_floor()
                garment(category, gender, size)
                slug = category.lower().replace(" ", "-")
                filename = f"garment_{slug}_{gender}_{size}.glb"
                export_glb(os.path.join(GLB_ROOT, filename))
                manifest["garments"].append({"category": category, "gender": gender, "size": size, "path": f"/assets/3d/glb/{filename}", "uv_layout": "salapang-template-v1"})
                if category == "Jersey" and gender == "male" and size == "M":
                    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SOURCE_ROOT, "salapang_garment_library.blend"))
    clear_scene()
    with open(os.path.join(ROOT, "manifest.json"), "w", encoding="utf-8") as handle:
        json.dump(manifest, handle, indent=2)


if __name__ == "__main__":
    build()
