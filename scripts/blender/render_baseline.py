"""Actual Blender baseline renders replaying the archived web fitting code.

The six Oxford UI screenshots are preserved separately in before/. These
baseline images are marked replays, not screenshots from historical sessions.
"""
import runpy
from pathlib import Path
import bpy
from mathutils import Vector

q=runpy.run_path(str(Path(__file__).with_name('quality_garments.py')))
ROOT=q['ROOT'];ART=q['ART']
factors={'XS':.90,'S':.95,'M':1,'L':1.06,'XL':1.13,'XXL':1.21}
for sex in ('male','female'):
    for category in q['CATEGORIES']:
        slug=category.lower().replace(' ','-')
        for size,factor in factors.items():
            q['clear_scene']()
            bpy.ops.import_scene.gltf(filepath=str(ART/'baseline-glb'/f'{slug}_{sex}_M.glb'))
            meshes=[obj for obj in bpy.context.scene.objects if obj.type=='MESH']
            # Scale each imported root as the former preview group did.
            for obj in list(bpy.context.scene.objects):
                if obj.parent is None:obj.scale*=factor
            bpy.context.view_layer.update()
            camera=q['studio']()
            bounds=[obj.matrix_world@Vector(corner) for obj in meshes for corner in obj.bound_box]
            low=Vector(tuple(min(p[i] for p in bounds) for i in range(3)))
            high=Vector(tuple(max(p[i] for p in bounds) for i in range(3)))
            center=(low+high)/2;span=max(high-low)*1.12
            scene=bpy.context.scene;scene.render.resolution_x=256;scene.render.resolution_y=256
            scene.render.image_settings.file_format='JPEG';scene.render.image_settings.quality=90
            directory=ART/'before-replay'/f'{slug}_{sex}_{size}';directory.mkdir(parents=True,exist_ok=True)
            for view,direction in (('front',(0,-3,.1)),('back',(0,3,.1)),('side',(3,0,.1))):
                camera.location=center+Vector(direction);camera.rotation_euler=(center-camera.location).to_track_quat('-Z','Y').to_euler();camera.data.ortho_scale=span
                scene.render.filepath=str(directory/f'{view}.jpg');bpy.ops.render.render(write_still=True)
            print('BASELINE_RENDERED',category,sex,size,flush=True)
