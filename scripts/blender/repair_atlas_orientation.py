"""Repair existing editable UVs without repeating their accepted cloth bake.

Geometry stays identical. Update export hashes and require fresh render evidence.
"""
from pathlib import Path
import json
import runpy
import sys
import bpy

q=runpy.run_path(str(Path(__file__).with_name('garment_release.py')))
ART=q['ART'];OUT=q['OUT']
audit=json.loads((ART/'mannequin-audit.json').read_text())
for record_path in sorted((ART/'validation').glob('*.json')):
    record=json.loads(record_path.read_text());identity=record_path.stem
    if '--variant' in sys.argv and identity!=sys.argv[sys.argv.index('--variant')+1]:continue
    source=ART/'sources'/f'{identity}.blend'
    bpy.ops.wm.open_mainfile(filepath=str(source))
    garment=next(obj for obj in bpy.context.scene.objects if obj.get('category')==record['category'])
    if garment.get('uv_orientation_version',0)>=2:continue
    mesh=garment.data;uv=mesh.uv_layers.active.data
    sex=record['sex'];bones=json.loads(next(obj for obj in bpy.context.scene.objects if obj.name.startswith('Mannequin')).get('preview_landmarks') or json.dumps(audit['bodies'][sex]['landmarks']))
    shoulder_z=bones['upperarm01.L'][2]
    if record['category']=='Pants':
        for item in uv:
            u,v=item.uv
            if v>.585:continue
            back=u>=.5;local=u-.5 if back else u
            front=.25-local if local<.25 else .75-local
            item.uv.x=1-front if back else front
    else:
        # Infer the source face winding from an unambiguous lower back region.
        back_sign=sum(face.normal.y for face in mesh.polygons if .05<sum(uv[i].uv.y for i in face.loop_indices)/len(face.loop_indices)<.4 and min(uv[i].uv.x for i in face.loop_indices)>=.5)
        back_sign=1 if back_sign>=0 else -1
        for face in mesh.polygons:
            coordinates=[uv[i].uv.copy() for i in face.loop_indices]
            if max(p.y for p in coordinates)>.585:continue
            back=face.normal.y*back_sign>0
            mixed=(min(p.x for p in coordinates)<.5<max(p.x for p in coordinates))
            warped=(back and min(p.x for p in coordinates)<.5) or (not back and max(p.x for p in coordinates)>.5)
            shoulder=face.center.z>shoulder_z-.04 and (mixed or warped or face.normal.z>.60)
            if shoulder:
                for index in face.loop_indices:
                    point=mesh.vertices[mesh.loops[index].vertex_index].co
                    name='leftSleeve' if point.x>=0 else 'rightSleeve';x,y,w,h=q['ATLAS'][name]
                    u=(abs(point.x)-(.066 if sex=='female' else .075))*.8+.02
                    uv[index].uv=(x+max(.005,min(w-.005,u)),.84+(point.y-bones['neck01'][1])*.8)
            elif back:
                for index in face.loop_indices:uv[index].uv.x=max(.5,min(1,1.5-uv[index].uv.x))
        for child in garment.children_recursive:
            if not child.name.startswith('Notched_lapel_'):continue
            layer=child.data.uv_layers.active.data
            low=bones['spine04'][2]+.10;high=bones['neck01'][2]-.04
            for face in child.data.polygons:
                for index in face.loop_indices:
                    point=child.data.vertices[child.data.loops[index].vertex_index].co
                    t=max(0,min(1,(point.z-low)/(high-low)))
                    old=layer[index].uv.x;s=min(1,max(0,abs(old-(.75 if old>.5 else .25))/.045))
                    layer[index].uv=q['panel_uv']('collar',.05+t*.84,.10+s*.65)
    mesh.update();garment['uv_orientation_version']=2
    q['frame_editable_camera']()
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(source),compress=True)
    asset=q['export_objects']([garment]+list(garment.children_recursive),OUT/'glb'/f'garment_{identity}.glb')
    record['asset']=asset;record['uv_orientation_version']=2;record['render_revision_pending']=True
    record['visual_status']='awaiting-inspection'
    record_path.write_text(json.dumps(record,indent=2))
    print('UV_ORIENTATION_REPAIRED',identity,flush=True)
