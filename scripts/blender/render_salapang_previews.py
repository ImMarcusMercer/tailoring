import bpy
import math
import os
import sys
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
root = os.path.abspath(args[0] if args else os.path.join(os.getcwd(), "public", "assets", "3d"))
glb_root = os.path.join(root, "glb")
render_root = os.path.join(root, "renders")
os.makedirs(render_root, exist_ok=True)


def point_camera(camera, target):
    camera.rotation_euler = (Vector(target) - camera.location).to_track_quat("-Z", "Y").to_euler()


def render_asset(filename, prefix):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(glb_root, filename))
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH" and obj.name != "Display_Floor"]
    bounds = [obj.matrix_world @ Vector(corner) for obj in meshes for corner in obj.bound_box]
    min_v = Vector((min(v.x for v in bounds), min(v.y for v in bounds), min(v.z for v in bounds)))
    max_v = Vector((max(v.x for v in bounds), max(v.y for v in bounds), max(v.z for v in bounds)))
    target = ((min_v.x + max_v.x) / 2, (min_v.y + max_v.y) / 2, (min_v.z + max_v.z) / 2)
    span = max(max_v.x - min_v.x, max_v.y - min_v.y, max_v.z - min_v.z)

    world = bpy.context.scene.world or bpy.data.worlds.new("PreviewWorld")
    bpy.context.scene.world = world
    world.color = (0.015, 0.02, 0.03)
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.015, 0.02, 0.03, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.35

    for name, location, energy, size in (
        ("Key", (2.4, 3.0, 3.5), 900, 2.0),
        ("Fill", (-2.0, 1.8, 1.4), 600, 1.6),
        ("Rim", (0.0, 2.6, -3.5), 1000, 1.8),
    ):
        data = bpy.data.lights.new(name, "AREA")
        data.energy = energy
        data.shape = "DISK"
        data.size = size
        light = bpy.data.objects.new(name, data)
        light.location = location
        point_camera(light, target)
        bpy.context.collection.objects.link(light)

    camera_data = bpy.data.cameras.new("PreviewCamera")
    camera = bpy.data.objects.new("PreviewCamera", camera_data)
    camera_data.lens = 58
    bpy.context.collection.objects.link(camera)
    bpy.context.scene.camera = camera
    bpy.context.scene.render.engine = "BLENDER_EEVEE_NEXT"
    bpy.context.scene.render.resolution_x = 700
    bpy.context.scene.render.resolution_y = 900
    bpy.context.scene.render.resolution_percentage = 100
    bpy.context.scene.render.image_settings.file_format = "PNG"
    bpy.context.scene.render.film_transparent = False

    for view, location in (
        ("front", (0, target[1], target[2] + span * 2.5)),
        ("back", (0, target[1], target[2] - span * 2.5)),
        ("three-quarter", (span * 1.9, target[1] + span * 0.05, target[2] + span * 1.9)),
    ):
        camera.location = location
        point_camera(camera, target)
        bpy.context.scene.render.filepath = os.path.join(render_root, f"{prefix}_{view}.png")
        bpy.ops.render.render(write_still=True)


render_asset("garment_jersey_male_M.glb", "jersey_male_M")
render_asset("garment_jersey_female_M.glb", "jersey_female_M")
print("PREVIEWS_RENDERED")
