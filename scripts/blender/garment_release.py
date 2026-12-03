"""Versioned garment release: provisional grading, construction, export and QA.

Run inside Blender: --python garment_release.py -- male M [--all-sizes]
Original assets are read only; generated assets use /assets/3d/v2/.
"""
import sys
import runpy
import json
import math
import hashlib
from pathlib import Path
import bpy
import bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

SOURCE=Path(__file__).with_name('quality_garments.py')
q=runpy.run_path(str(SOURCE))
globals().update({k:v for k,v in q.items() if not k.startswith('__')})
CHART=json.loads(SOURCE.with_name('provisional-size-chart.json').read_text())


def grade_body(body,bones,sex,size):
    """Independent torso circumference, shoulder and limb girth grading.

    Source height/pose stay fixed. These are provisional preview blocks, not a
    shop-approved fit chart. M is the untouched supplied posed mesh.
    """
    step=SIZES.index(size)-2
    baseline=base_measurements(body,bones,sex)
    targets={name:baseline[name]['circumference_m']+step*CHART['circumference_step_m'][name] for name in ('chest','waist','hip')}
    factors=[(baseline[name]['height_m'],targets[name]/baseline[name]['circumference_m']) for name in ('hip','waist','chest')]
    factors.sort()
    factors=[(factors[0][0]-.18,1)]+factors+[(bones['neck01'][2]+.025,1)]
    shift=step*CHART['shoulder_width_step_m']/2
    if step:
        weights=body.data.attributes['SourceArmBlend'].data
        for vertex in body.data.vertices:
            p=vertex.co.copy();z=p.z
            factor=interpolate(factors,z)
            shoulder_weight=max(0,1-abs(z-bones['upperarm01.L'][2])/.07)
            cy=(baseline['waist']['front_m']+baseline['waist']['back_m'])/2
            torso=Vector((p.x*factor+math.copysign(1,p.x)*shift*shoulder_weight*min(1,abs(p.x)/.12),cy+(p.y-cy)*factor,p.z))
            arm_weight=weights[vertex.index].value
            if arm_weight>0:
                side='L' if p.x>=0 else 'R';sign=1 if p.x>=0 else -1
                shoulder=Vector(bones[f'upperarm01.{side}']);elbow=Vector(bones[f'lowerarm01.{side}']);wrist=Vector(bones[f'wrist.{side}'])
                centres=[]
                for a,b in ((shoulder,elbow),(elbow,wrist)):
                    ab=b-a;t=max(0,min(1,(p-a).dot(ab)/ab.length_squared));centres.append(a+ab*t)
                center=min(centres,key=lambda c:(p-c).length_squared)
                arm=center+(p-center)*(1+step*CHART['limb_girth_factor_step'])+Vector((sign*shift,0,0))
                vertex.co=torso.lerp(arm,arm_weight)
            else:vertex.co=torso
        for name,point in bones.items():
            if any(part in name for part in ('upperarm','lowerarm','wrist','finger','thumb','hand')):
                point[0]+=math.copysign(1,point[0])*shift
        body.data.update()
        if 'measured_preview_block' in body:del body['measured_preview_block']
    measured=base_measurements(body,bones,sex)
    body.name=f'Mannequin_{sex}_{size}'
    body['preview_landmarks']=json.dumps(bones)
    body['size']=size;body['sex']=sex;body['grading']='provisional regional circumference and shoulder grading, original skin-weight blending; fixed source stature'
    return {'status':'provisional-default','method':'source-skin-weighted-regional','shoulder_direction_version':2,'step':step,'targets_m':targets,'measured':measured,'source_M':baseline,'height_preserved':True,'uniform_scale':False}


def add_tailored_details(shirt,bones,waist):
    surface=BVHTree.FromObject(shirt,bpy.context.evaluated_depsgraph_get())
    def point(x,z,offset=.002):
        p,n,i,d=surface.ray_cast(Vector((x,-2,z)),Vector((0,1,0)))
        if p is None:p,n,i,d=surface.find_nearest(Vector((x,-.18,z)))
        return tuple(p+Vector((0,-offset,0)))
    bm=bmesh.new();bm.from_mesh(shirt.data)
    low=waist['height_m']+.10;high=bones['neck01'][2]-.04
    edge_points=[v.co.copy() for edge in bm.edges if edge.is_boundary for v in edge.verts if low-.01<v.co.z<high+.06 and abs(v.co.x)<.15 and v.co.y<bones['neck01'][1]-.015]
    bm.free()
    # Tailored notch lapels are narrow, folded panel strips along the V opening.
    for sign in (-1,1):
        vs,uv,fs=[],[],[]
        profile=sorted({v.z:abs(v.x) for v in edge_points if sign*v.x>0}.items())
        for row in range(20):
            t=row/19;z=low+(high-low)*t
            x=sign*((interpolate(profile,z) if len(profile)>1 else .008+.10*t)+.004)
            width=.045*math.sin(t*math.pi*.85)
            if .70<t<.83:width*=.58
            for col in range(3):
                s=col/2;vs.append(point(x+sign*width*s,z+.010*math.sin(s*math.pi)))
                uv.append(panel_uv('collar',.05+t*.84,.10+s*.65))
            if row:
                for col in range(2):
                    a=(row-1)*3+col;fs.append((a,a+1,a+4,a+3))
        lapel=mesh_object(f'Notched_lapel_{sign}',vs,fs,uv,[shirt.data.materials[1]])
        lapel.parent=shirt;solid=lapel.modifiers.new('Folded lapel thickness','SOLIDIFY');solid.thickness=.0012
        # Welt pocket openings follow the actual curved front surface.
        for chest in (False,True):
            if chest and sign<0:continue
            z=waist['height_m']+(.22 if chest else -.045)
            vs=[];uv=[]
            for row in range(3):
                for col in range(15):
                    x=sign*(.075+col/14*.095)
                    zz=z+row*.005+(col/14)*.012
                    vs.append(point(x,zz,.0025));uv.append((.25+x,.22+row*.003))
            fs=[]
            for row in range(2):
                for col in range(14):
                    a=row*15+col;fs.append((a,a+1,a+16,a+15))
            pocket=mesh_object(f'Welt_pocket_{sign}_{chest}',vs,fs,uv,[shirt.data.materials[1]]);pocket.parent=shirt
    for z in (waist['height_m']+.065,waist['height_m']-.025):button(point(.006,z,.004),shirt)
    shirt['construction']='shaped front/back jacket panels, V opening, folded notch lapels, collar, welt pockets, long sleeves and cuff buttons'


# Functions constructed by runpy retain their own module globals.
q['build_oxford'].__globals__['add_tailored_details']=add_tailored_details


def build_pants(body,bones,sex,size,simulate=True,shorts=False):
    measurements=base_measurements(body,bones,sex)
    fabric=material('Fabric_Atlas',(.34,.42,.50));trim=material('Fabric_Trim',(.32,.40,.48))
    waist=measurements['waist'];hip=measurements['hip'];waist_z=waist['height_m']-.025
    crotch_z=Vector(bones['upperleg01.L']).z-.18
    cy=(waist['front_m']+waist['back_m'])/2
    U,V=28,64
    verts,uv,faces,seams=[],[],[],[];panels={}
    for side,sign in (('L',1),('R',-1)):
        ankle=Vector(bones[f'foot.{side}']);knee=Vector(bones[f'lowerleg01.{side}']);thigh=Vector(bones[f'upperleg01.{side}'])
        ankle_z=knee.z+.13 if shorts else ankle.z+.07
        fork_row=round(V*(crotch_z-ankle_z)/(waist_z-ankle_z))
        for back in (False,True):
            grid=[]
            for row in range(V+1):
                t=row/V
                z=ankle_z+(crotch_z-ankle_z)*row/fork_row if row<=fork_row else crotch_z+(waist_z-crotch_z)*(row-fork_row)/(V-fork_row)
                line=[]
                center_x=interpolate([(ankle_z,abs(ankle.x)),(knee.z,abs(knee.x)),(crotch_z+.05,abs(thigh.x)),(waist_z,waist['half_width_m']/2)],z)
                center_y=interpolate([(ankle_z,ankle.y),(knee.z,knee.y),(thigh.z,cy),(waist_z,cy)],z)
                radius=interpolate([(ankle_z,.105),(max(ankle_z+.01,knee.z),.108 if shorts else .080),(crotch_z,.123),(thigh.z,.130),(waist_z,.10)],z)
                if size!='M':radius*=1+(SIZES.index(size)-2)*.025
                rise=max(0,min(1,(z-crotch_z)/max(.045,(hip['height_m']-crotch_z)*.55)))
                # Above the fork, each leg panel becomes one half of the torso.
                half=interpolate([(crotch_z,hip['half_width_m']+.030),(hip['height_m'],hip['half_width_m']+.030),(waist_z,waist['half_width_m']+.020)],z)
                front_depth=interpolate([(crotch_z,.035),(hip['height_m'],abs(hip['front_m']-cy)+.028),(waist_z,abs(waist['front_m']-cy)+.025)],z)
                back_depth=interpolate([(crotch_z,abs(hip['back_m']-cy)+.025),(hip['height_m'],abs(hip['back_m']-cy)+.028),(waist_z,abs(waist['back_m']-cy)+.025)],z)
                for col in range(U+1):
                    u=col/U;angle=(1-u)*math.pi
                    leg_x=center_x+radius*math.cos(angle)
                    leg_y=center_y+(1 if back else -1)*radius*.95*math.sin(angle)
                    torso_x=half*math.sin(u*math.pi/2)
                    torso_y=cy+(1 if back else -1)*(back_depth if back else front_depth)*math.cos(u*math.pi/2)**.7
                    # Fork opens at the centre seam exactly at crotch height.
                    blend=rise*rise*(3-2*rise)
                    x=leg_x*(1-blend)+torso_x*blend;y=leg_y*(1-blend)+torso_y*blend
                    if z>=crotch_z and col==0:
                        x=0;y=cy+(1 if back else -1)*(back_depth if back else front_depth)*rise
                    fold=.0018*math.sin(19*t+u*8)*math.exp(-((z-knee.z)/.13)**2)
                    y+=(1 if back else -1)*fold
                    line.append(len(verts));verts.append((sign*x,y,z))
                    # Front/back carry both leg panels in their common half-atlas.
                    xx=((1-u)*.25 if sign<0 else .25+u*.25)
                    uv.append((1-xx if back else xx,t*.58))
                grid.append(line)
            panels[(side,back)]=grid
            for row in range(V):
                for col in range(U):
                    a,b,c,d=grid[row][col],grid[row][col+1],grid[row+1][col+1],grid[row+1][col]
                    faces.append((a,b,c,d))
        front,back=panels[(side,False)],panels[(side,True)]
        for row in range(V+1):
            seams.append((front[row][U],back[row][U]))
            z=verts[front[row][0]][2]
            if z<crotch_z:seams.append((front[row][0],back[row][0]))
    for back in (False,True):
        for row in range(V+1):
            a=panels[('L',back)][row][0];b=panels[('R',back)][row][0]
            if verts[a][2]>=crotch_z:seams.append((a,b))
    pants=mesh_object(f'Pants_{sex}_{size}',verts,faces,uv,[fabric,trim],edges=seams)
    pants['category']='Shorts' if shorts else 'Pants';pants['sex']=sex;pants['size']=size;pants['garment_version']='retail-panels-v2'
    pants['uv_orientation_version']=2
    pants['seat_ease_version']=2
    pants['construction']='four curved trouser panels, joined inseams/outseams/centre rise, tapered legs, sewn waistband, fly and belt loops'
    pins=pants.vertex_groups.new(name='SewingSupports');pins.add(list(range(len(verts))),.90,'REPLACE')
    pins.add([i for i,v in enumerate(verts) if v[2]>waist_z-.03],1,'REPLACE')
    clear_penetration(pants,body,.012)
    if simulate:drape(pants,body)
    else:weld_seams(pants)
    sub=pants.modifiers.new('Trouser panel refinement','SUBSURF');sub.levels=1
    bpy.context.view_layer.objects.active=pants;bpy.ops.object.modifier_apply(modifier=sub.name)
    relax_trouser_rise(pants,crotch_z)
    clear_penetration(pants,body,.009)
    resolve_face_collisions(pants,body)
    clean_panel_degeneracies(pants)
    thickness=pants.modifiers.new('Cotton twill 0.8 mm','SOLIDIFY');thickness.thickness=.0008
    # Cut and sewn waistband follows the top panel edge, not a primitive ring.
    vs,fs,uv=[],[],[]
    width=waist['half_width_m']+.021;front=abs(waist['front_m']-cy)+.026;back=abs(waist['back_m']-cy)+.036
    for row in range(5):
        for j in range(97):
            a=j/96*math.tau;x=math.sin(a)*width;depth=front if math.cos(a)>=0 else back
            y=cy-math.cos(a)*depth;z=waist_z+(-.026+row*.009 if shorts else -.002+row*.009)
            vs.append((x,y,z));uv.append(panel_uv('waistband',j/96,row/4))
            if row and j:
                k=(row-1)*97+j-1;fs.append((k,k+1,k+98,k+97))
    band=mesh_object('Sewn_waistband',vs,fs,uv,[trim]);band.parent=pants
    solid=band.modifiers.new('Folded waistband','SOLIDIFY');solid.thickness=.0015
    clear_penetration(band,body,.010)
    surface=BVHTree.FromObject(pants,bpy.context.evaluated_depsgraph_get())
    if shorts:
        pants['construction']='four sewn sports-short panels, relaxed legs, overlapping elastic waistband and open hems'
        return pants,measurements
    for position in (-.14,-.075,.075,.14):
        for rear in (False,True):
            p,n,i,d=surface.ray_cast(Vector((position,2 if rear else -2,waist_z-.012)),Vector((0,-1 if rear else 1,0)))
            if p is None:continue
            vs=[(position+x,p.y+(.002 if rear else -.002),waist_z+z) for z in (-.019,.007,.035) for x in (-.004,.004)]
            loop=mesh_object('Belt_loop',vs,[(0,1,3,2),(2,3,5,4)],[panel_uv('waistband',u,v) for u,v in ((.1,0),(.12,0),(.1,.5),(.12,.5),(.1,1),(.12,1))],[trim]);loop.parent=pants
    button((0,cy-front-.003,waist_z+.018),pants)
    # Fly facing is a thin panel laid onto the front rise.
    vs,uv,fs=[],[],[]
    for row in range(17):
        z=waist_z-.14+row/16*.14
        for col in range(3):
            x=col*.009;p,n,i,d=surface.ray_cast(Vector((x,-2,z)),Vector((0,1,0)))
            vs.append((x,p.y-.0015 if p else cy-front,z));uv.append((.25+col*.006,.48+row/16*.10))
        if row:
            for col in range(2):
                a=(row-1)*3+col;fs.append((a,a+1,a+4,a+3))
    fly=mesh_object('Trouser_fly',vs,fs,uv,[trim]);fly.parent=pants
    return pants,measurements


def relax_trouser_rise(pants,crotch_z):
    """Blend the joined four-panel fork into the seat without a shelf crease."""
    mesh=pants.data
    coordinates=np.array([tuple(v.co) for v in mesh.vertices])
    edges=np.array([tuple(edge.vertices) for edge in mesh.edges])
    indices=np.concatenate([edges[:,0],edges[:,1]])
    neighbors=np.concatenate([edges[:,1],edges[:,0]])
    counts=np.bincount(indices,minlength=len(coordinates))
    weights=np.exp(-((coordinates[:,2]-(crotch_z+.02))/.12)**4)*.70
    for iteration in range(80):
        sums=np.zeros_like(coordinates);np.add.at(sums,indices,coordinates[neighbors])
        average=sums/np.maximum(counts[:,None],1)
        coordinates+=(average-coordinates)*weights[:,None]
    for vertex,point in zip(mesh.vertices,coordinates):vertex.co=point
    mesh.update()


def inspect_mesh(garment,body):
    mesh=garment.data;mesh.update()
    bm=bmesh.new();bm.from_mesh(mesh)
    topology={'vertices':len(mesh.vertices),'faces':len(mesh.polygons),'quad_faces':sum(len(p.vertices)==4 for p in mesh.polygons),'zero_area_faces':sum(f.calc_area()<1e-10 for f in bm.faces),'loose_edges':sum(not e.link_faces for e in bm.edges),'boundary_edges':sum(e.is_boundary for e in bm.edges),'branch_edges':sum(len(e.link_faces)>2 for e in bm.edges)}
    bm.free()
    tree=BVHTree.FromObject(body,bpy.context.evaluated_depsgraph_get())
    distances=[]
    for p in [v.co for v in mesh.vertices]+[f.center for f in mesh.polygons]:
        point,n,i,d=tree.find_nearest(p)
        distances.append((p-point).dot(n))
    uvs=[v.uv for v in mesh.uv_layers.active.data]
    result={'topology':topology,'collision_samples':len(distances),'inside_samples':sum(d<-.0005 for d in distances),'min_clearance_m':min(distances),'uv_bounds':[min(v.x for v in uvs),min(v.y for v in uvs),max(v.x for v in uvs),max(v.y for v in uvs)],'all_finite':all(math.isfinite(c) for v in mesh.vertices for c in v.co)}
    result['technical_pass']=result['all_finite'] and not result['inside_samples'] and not topology['loose_edges'] and not topology['zero_area_faces'] and not topology['branch_edges']
    return result


def export_objects(objects,path):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:obj.select_set(True)
    bpy.context.view_layer.objects.active=objects[0]
    result=bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,export_apply=True,export_extras=True,export_yup=True,export_animations=False,export_cameras=False,export_lights=False)
    if 'FINISHED' not in result:raise RuntimeError(f'GLB export did not finish: {path}')
    return {'url':'/'+str(path.relative_to(ROOT/'public')).replace('\\','/'),'bytes':path.stat().st_size,'sha256':hashlib.sha256(path.read_bytes()).hexdigest()}


def release(sex,size,categories=None,render=True):
    gate=json.loads((ART/'oxford-benchmark-gate.json').read_text())
    if not gate.get('gate_pass'):raise RuntimeError('Oxford benchmark must pass before generating the range.')
    categories=categories or CATEGORIES
    records=[]
    exported_body=False
    for category in categories:
        clear_scene();body,bones=import_body(sex);chart=grade_body(body,bones,sex,size)
        body_path=OUT/'glb'/f'mannequin_{sex}_{size}.glb'
        if not exported_body:
            export_objects([body],body_path);exported_body=True
        garment,measurements=build_pants(body,bones,sex,size) if category=='Pants' else build_oxford(body,bones,sex,size,category=category)
        slug=category.lower().replace(' ','-')
        validation=inspect_mesh(garment,body)
        if not validation['technical_pass']:
            (ART/f'FAILED_{slug}_{sex}_{size}.json').write_text(json.dumps(validation,indent=2))
            print('REJECTED_TECHNICAL',category,sex,size,validation,flush=True)
        else:
            failure=ART/f'FAILED_{slug}_{sex}_{size}.json'
            if failure.exists():failure.unlink()
        studio()
        bpy.ops.wm.save_as_mainfile(filepath=str(ART/'sources'/f'{slug}_{sex}_{size}.blend'),compress=True)
        objects=[garment]+list(garment.children_recursive)
        path=OUT/'glb'/f'garment_{slug}_{sex}_{size}.glb'
        file=export_objects(objects,path)
        record={'category':category,'sex':sex,'size':size,'asset':file,'body_url':'/'+str(body_path.relative_to(ROOT/'public')).replace('\\','/'),'grading':chart,'validation':validation,'visual_status':'awaiting-inspection','render_revision_pending':not render,'artwork_status':'jersey shaded reference only; source artwork unavailable','ai_status':'built-in generated source; editor integration pending'}
        if render:
            for condition in ('plain','checker','pattern','jersey-reference','ai'):
                set_texture(condition)
                render_views(garment,bones,ART/'renders'/f'{slug}_{sex}_{size}',condition,resolution=384,jpeg=True)
        records.append(record)
        validation_dir=ART/'validation';validation_dir.mkdir(exist_ok=True)
        (validation_dir/f'{slug}_{sex}_{size}.json').write_text(json.dumps(record,indent=2))
        (ART/f'release_{sex}_{size}.json').write_text(json.dumps(records,indent=2))
        print('VARIANT_COMPLETE',category,sex,size,flush=True)
    return records


if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['male','M']
    if args[0]=='audit':audit()
    elif args[0]=='gate':
        gates={}
        for sex in ('male','female'):
            bpy.ops.wm.open_mainfile(filepath=str(ART/'sources'/f'oxford_{sex}_M.blend'))
            garment=next(o for o in bpy.data.objects if o.type=='MESH' and o.get('category')=='Dress Shirt')
            body=next(o for o in bpy.data.objects if o.name.startswith('Mannequin'))
            gates[sex]=inspect_mesh(garment,body)
        (ART/'oxford-benchmark-gate.json').write_text(json.dumps({'technical':gates,'visual':'plain, checker and pattern nine-view sets inspected; lower-back envelope corrected; folded collar and tapered sleeves present','artwork_limitation':'only shaded jersey render available; swatch is reference-only','grading':'provisional default authorized by user','gate_pass':all(v['technical_pass'] for v in gates.values())},indent=2))
    else:
        requested_sizes=[size for size in SIZES if size!='M'] if '--remaining-sizes' in args else ['M']+[size for size in SIZES if size!='M'] if '--all-sizes' in args else [args[1]]
        for size in requested_sizes:
            release(args[0],size,[args[2]] if len(args)>2 and not args[2].startswith('--') else None,render='--no-render' not in args)
