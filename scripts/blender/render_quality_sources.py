"""Upgrade early inspection renders from their identical editable geometry."""
from pathlib import Path
import json
import copy
import runpy
import bpy

q=runpy.run_path(str(Path(__file__).with_name('quality_garments.py')))
ART=q['ART'];audit=json.loads((ART/'mannequin-audit.json').read_text())
for record_path in sorted((ART/'validation').glob('*.json')):
    record=json.loads(record_path.read_text());identity=record_path.stem
    directory=ART/'renders'/identity
    images=list(directory.glob('*.jpg'))
    complete=len(images)==45 and not record.get('render_revision_pending')
    if complete:
        for path in images:
            image=bpy.data.images.load(str(path),check_existing=False)
            valid=min(image.size)>=384;bpy.data.images.remove(image)
            if not valid:complete=False;break
    if complete:continue
    source=ART/'sources'/f'{identity}.blend'
    bpy.ops.wm.open_mainfile(filepath=str(source))
    garment=next(obj for obj in bpy.context.scene.objects if obj.get('category')==record['category'])
    body=next(obj for obj in bpy.context.scene.objects if obj.name.startswith('Mannequin'))
    if body.get('preview_landmarks'):bones=json.loads(body['preview_landmarks'])
    else:
        bones=copy.deepcopy(audit['bodies'][record['sex']]['landmarks']);shift=record['grading']['step']*.006
        for name,point in bones.items():
            if any(part in name for part in ('upperarm','lowerarm','wrist','finger','thumb','hand')):
                point[0]+=shift if point[0]>0 else -shift
    for condition in ('plain','checker','pattern','jersey-reference','ai'):
        q['set_texture'](condition)
        q['render_views'](garment,bones,directory,condition,resolution=384,jpeg=True)
    record.pop('render_revision_pending',None)
    record_path.write_text(json.dumps(record,indent=2))
    print('FULL_INSPECTION_RESOLUTION',identity,flush=True)
