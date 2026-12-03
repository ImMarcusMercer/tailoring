"""Give generated source files a useful default camera without changing meshes."""
from pathlib import Path
import runpy
import bpy

q=runpy.run_path(str(Path(__file__).with_name('quality_garments.py')))
for path in sorted((q['ART']/'sources').glob('*.blend')):
    bpy.ops.wm.open_mainfile(filepath=str(path))
    if not any(obj.get('garment_version')=='retail-panels-v2' for obj in bpy.context.scene.objects):continue
    q['frame_editable_camera']()
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(path),compress=True)
    print('EDITABLE_SOURCE_CAMERA',path.name,flush=True)
