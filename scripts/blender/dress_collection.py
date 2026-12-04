"""Reusable sewn dress blocks. Historical v2 assets are read-only.
Shared shoulder/armscye/sleeve construction comes from the inspected retail block.
Distinct silhouette profiles, neckline drafts, waist placement and details are
configured in styles.json. Run inside Blender with -- SIZE [STYLE|all] [--render].
"""
import runpy,sys,json,hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
q=runpy.run_path(str(ROOT/'scripts/blender/garment_release.py'))
globals().update({k:v for k,v in q.items() if not k.startswith('__')})
OUT=ROOT/'public/assets/3d/dresses'
ART=ROOT/'artifacts/dresses'
STYLES=json.loads((OUT/'styles.json').read_text())
for folder in (OUT/'glb', ART/'validation',ART/'sources',ART/'renders'):folder.mkdir(parents=True,exist_ok=True)

def build_dress(body, bones, size, style):
    sex="female"
    config=style["geometry"]
    category="Polo" if style["necklineVariant"]=="polo" else "Dress Shirt" if style["necklineVariant"]=="collared" else "Dress"
    simulate=False
    """Front/back sewing blocks, shaped armscyes, sewn sleeve caps and collar.

    Meshes are drafted as quad panel grids; no primitive torso/sleeve meshes are
    used. Their UV islands retain the flat-panel coordinates before draping.
    """
    cloth = material("Fabric_Atlas", (0.57,0.69,0.79))
    trim = material("Fabric_Trim", (0.55,0.67,0.77))
    measurements = base_measurements(body,bones,sex)
    shoulder = Vector(bones["upperarm01.L"])
    neck = Vector(bones["neck01"])
    chest = measurements["chest"]; waist = measurements["waist"]; hip = measurements["hip"]
    sleeveless = style["sleeveVariant"] == "none"
    short = style["sleeveVariant"] == "short"
    dress = True
    blazer = category == "Blazer"
    knee_z=bones["lowerleg01.L"][2]
    hem_z={"above-knee":knee_z+.09,"knee":knee_z-.015,"midi":knee_z*.56,"maxi":.105}[style["lengthVariant"]]
    seam_z=chest["height_m"]-.105 if style["construction"]=="high-waist" else waist["height_m"]
    flare=config["hemFlare"]
    # Distinct drafted profiles, rather than scaling a finished tunic.
    hip_z=hip["height_m"]
    hem_width=hip["half_width_m"]+flare
    shoulder_z = shoulder.z+0.018
    neck_z = neck.z-0.012
    half_width = [(hem_z,hem_width),(hip_z,hip["half_width_m"]+.025+flare*.13),(seam_z,waist["half_width_m"]+config["waistEase"]),(chest["height_m"],chest["half_width_m"]+.025),(shoulder_z,abs(shoulder.x)+.012)]
    if style["id"]=="shift":half_width=[(hem_z,hem_width),(waist["height_m"],hip["half_width_m"]+.025),(chest["height_m"],chest["half_width_m"]+.035),(shoulder_z,abs(shoulder.x)+.012)]
    if style["id"]=="empire-waist":half_width=[(hem_z,hem_width),(hip_z,hip["half_width_m"]+.080),(waist["height_m"],waist["half_width_m"]+.060),(seam_z,chest["half_width_m"]+.012),(chest["height_m"],chest["half_width_m"]+.025),(shoulder_z,abs(shoulder.x)+.012)]
    half_width.sort()
    cy = (waist["front_m"]+waist["back_m"])*0.5
    widths = lambda z: interpolate(half_width,z)
    chest_front=min(section(body,shoulder.z-offset,.25)["front_m"] for offset in (.09,.13,.17,.21))
    front_depth = lambda z: interpolate([(hem_z,abs(hip["front_m"]-cy)+(.035+flare*.32)),(waist["height_m"],abs(waist["front_m"]-cy)+config["waistEase"]),(chest["height_m"],abs(chest_front-cy)+0.038),(shoulder_z-.06,abs(chest_front-cy)+0.038),(neck_z,0.09)],z)
    back_depth = lambda z: interpolate([(hem_z,abs(hip["back_m"]-cy)+(.045+flare*.36)),(waist["height_m"],abs(waist["back_m"]-cy)+config["waistEase"]+.012),(chest["height_m"],abs(chest["back_m"]-cy)+0.035),(neck_z,0.075)],z)
    U,V = 40,64
    neck_column = 8 if style["necklineVariant"] in ("round","square","v","boat") else 5
    underarm_row = round(V*(shoulder_z-(.16 if sex=='female' else .18)-hem_z)/(shoulder_z-hem_z))
    verts, uv, faces, slots, seams = [],[],[],[],[]
    face_uvs={}
    panels = {}
    for back in (False, True):
        grid = []
        for row in range(V+1):
            v = row/V
            line = []
            for column in range(U+1):
                u = (column-U/2)/(U/2)
                n = abs(u)
                neck_fraction = neck_column/(U/2)
                if n < neck_fraction:
                    top_z = neck_z - (0.018 if back else 0.065)*(1-(n/neck_fraction)**0.7)
                else:
                    top_z = neck_z+(shoulder_z-neck_z)*(n-neck_fraction)/(1-neck_fraction)
                if blazer and not back:
                    # Draft the V opening through the entire panel column.
                    # Lowering only its last rows folds the chest panel back
                    # over itself instead of cutting a real jacket opening.
                    top_z=waist['height_m']+.10+(neck_z-waist['height_m']-.10)*min(1,n/(neck_fraction+.12))
                bottom_z = hem_z+(0.008 if short or dress or blazer else .045)*n**3
                z = bottom_z+(top_z-bottom_z)*v
                x = math.sin(u*math.pi/2)*widths(z)
                depth = (back_depth(z) if back else front_depth(z))*max(0,math.cos(u*math.pi/2))**.7
                # Sleeve-cap armhole is an open shaped curve, not a cut cylinder.
                arm_t = max(0,(row-underarm_row)/(V-underarm_row))
                depth += 0.078*math.sin(arm_t*math.pi)*n**5
                y = cy+(1 if back else -1)*depth
                fold = 0.0016*math.sin(18*u+v*7)*math.sin(v*math.pi)**2*(0.35+0.65*n)
                if z<seam_z and config["folds"]:
                    skirt_t=max(0,min(1,(seam_z-z)/(seam_z-hem_z)))
                    fold+=(.004+.012*skirt_t)*math.sin(u*math.pi*config["folds"])*math.sin(skirt_t*math.pi*.75)
                    x+=math.sin(u*math.pi/2)*abs(fold)*1.2
                y += (1 if back else -1)*fold
                if v>.84:
                    blend=(v-.84)/.16;blend=blend*blend*(3-2*blend)
                    if n<=neck_fraction:
                        angle=u/neck_fraction*math.pi/2
                        edge_x=math.sin(angle)*((.086 if sex=="female" else .095) if sleeveless else (0.066 if sex=="female" else 0.075))
                        edge_y=neck.y+(1 if back else -1)*((.065 if sleeveless else .044) if sex=="female" else (.072 if sleeveless else .052))*math.cos(angle)
                    else:
                        along=(n-neck_fraction)/(1-neck_fraction)
                        edge_x=math.copysign((0.066 if sex=="female" else .075)*(1-along)+(abs(shoulder.x)+(-.022 if sleeveless else .026))*along,u)
                        edge_y=neck.y+(1 if back else -1)*.035*math.sin(along*math.pi)
                    drop=.018 if back else {"round":.095,"square":.090,"v":.145,"boat":.035,"polo":.025,"collared":.025}[style["necklineVariant"]]
                    edge_z=neck_z-drop*(1-min(1,n/neck_fraction)) if n<=neck_fraction else neck_z+(shoulder_z-neck_z)*(n-neck_fraction)/(1-neck_fraction)
                    if style["necklineVariant"] in ("round","square","boat") and not back and n<=neck_fraction:
                        edge_z=neck_z-drop*(1-(n/neck_fraction)**(8 if style["necklineVariant"]=="square" else 2))**.5
                    if blazer and not back:
                        edge_z=waist["height_m"]+.10+(neck_z-waist["height_m"]-.10)*min(1,n/(neck_fraction+.12))
                        edge_x=math.copysign(abs(edge_x)+.010*(1-min(1,n/(neck_fraction+.12))),u) if abs(u)>0 else .0
                        edge_y=cy-front_depth(edge_z)*max(0,1-(edge_x/widths(edge_z))**2)**.35
                    x=x*(1-blend)+edge_x*blend;y=y*(1-blend)+edge_y*blend;z=z*(1-blend)+edge_z*blend
                line.append(len(verts)); verts.append((x,y,z))
                # Panel atlas: front at (0,0), back at (0.5,0); sleeves above.
                uv.append((.5+(1-column/U)*.5 if back else column/U*.5, (z-hem_z)/(neck_z-hem_z)*0.58))
            grid.append(line)
        panels[back] = grid
        for row in range(V):
            for col in range(U):
                f=(grid[row][col],grid[row][col+1],grid[row+1][col+1],grid[row+1][col])
                faces.append(tuple(reversed(f)) if back else f); slots.append(0)
    front,back = panels[False],panels[True]
    for column in (0,U):
        for row in range(underarm_row+1):
            seams.append((front[row][column],back[row][column]))
    # Actual shoulder panels bridge front and back outside the neckline.
    for col in list(range(U//2-neck_column))+list(range(U//2+neck_column,U)):
        side='rightSleeve' if col<U//2 else 'leftSleeve'
        def shoulder_uv(index):
            p=Vector(verts[index]);u=(abs(p.x)-(.066 if sex=='female' else .075))*.8+.02
            x,y,w,h=ATLAS[side]
            return (x+max(.005,min(w-.005,u)),.84+(p.y-neck.y)*.8)
        face_uvs[len(faces)]=[panel_uv('collar',col/U,0),panel_uv('collar',col/U,1),panel_uv('collar',(col+1)/U,1),panel_uv('collar',(col+1)/U,0)] if sleeveless else [shoulder_uv(i) for i in (front[V][col],back[V][col],back[V][col+1],front[V][col+1])]
        faces.append((front[V][col],back[V][col],back[V][col+1],front[V][col+1])); slots.append(0)

    # Match each sleeve-cap edge one-for-one to its front/back armscye edge.
    for column,side in (() if sleeveless else ((0,"R"),(U,"L"))):
        root = [front[row][column] for row in range(underarm_row,V+1)] + [back[row][column] for row in range(V-1,underarm_row,-1)]
        centre = sum((Vector(verts[i]) for i in root),Vector())/len(root)
        arm = Vector(bones[f"upperarm01.{side}"])
        elbow = Vector(bones[f"lowerarm01.{side}"])
        wrist = Vector(bones[f"wrist.{side}"])
        points = [centre,arm.lerp(elbow,0.4),elbow,Vector(bones[f"lowerarm02.{side}"]),wrist]
        lengths = [0]
        for a,b in zip(points,points[1:]): lengths.append(lengths[-1]+(b-a).length)
        def path(t):
            d=t*lengths[-1]
            for i in range(len(points)-1):
                if d<=lengths[i+1]: return points[i].lerp(points[i+1],(d-lengths[i])/(lengths[i+1]-lengths[i]))
            return points[-1]
        axis=(path(0.1)-path(0)).normalized()
        normal=Vector((0,-1,0)); normal=(normal-axis*normal.dot(axis)).normalized()
        up=axis.cross(normal).normalized()
        radius0 = arm_radius(body,arm.lerp(elbow,.35),elbow-arm)+(.023 if blazer else .016)
        angles=[math.atan2((Vector(verts[i])-centre).dot(up)/0.105,(Vector(verts[i])-centre).dot(normal)/0.078) for i in root]
        unwrapped=list(np.unwrap(angles))
        direction=1 if unwrapped[-1]>unwrapped[0] else -1
        angular_u=[max(0,min(1,(angle-unwrapped[0])*direction/math.tau)) for angle in unwrapped]
        region=ATLAS['leftSleeve' if side=='L' else 'rightSleeve']
        def sleeve_uv(u,t):
            x,y,w,h=region
            return (x+u*w,y+h-t*(.14 if short else h))
        previous=root
        for ring in range(1,25):
            t=ring/24
            reach = .43 if short else 1
            c=path(t*reach)
            tangent=(path(min(1,t*reach+0.02))-path(max(0,t*reach-0.02))).normalized()
            normal=Vector((0,-1,0)); normal=(normal-tangent*normal.dot(tangent)).normalized()
            up=tangent.cross(normal).normalized()
            wrist_radius=arm_radius(body,wrist,Vector(bones[f"lowerarm02.{side}"])-wrist)+.014
            radius=interpolate([(0,radius0),(0.5,radius0*.91 if short else radius0*.86),(0.88,radius0*.88 if short else wrist_radius),(1,radius0*.88 if short else wrist_radius)],t)
            current=[]
            for j,angle in enumerate(angles):
                radial=normal*math.cos(angle)+up*math.sin(angle)
                fold=0.0018*math.sin(t*36+angle*3)*math.exp(-((t-.52)/.23)**2)
                point=c+radial*(radius+fold)
                if t<0.16:
                    point=Vector(verts[root[j]]).lerp(point,t/0.16)
                current.append(len(verts));verts.append(tuple(point))
                uv.append(sleeve_uv(angular_u[j],t))
            for j in range(len(root)):
                if ring==1:
                    next_u=angular_u[j+1] if j+1<len(root) else 1
                    face_uvs[len(faces)]=[sleeve_uv(angular_u[j],0),sleeve_uv(next_u,0),sleeve_uv(next_u,t),sleeve_uv(angular_u[j],t)]
                elif j==len(root)-1:
                    face_uvs[len(faces)]=[sleeve_uv(angular_u[j],t-1/24),sleeve_uv(1,t-1/24),sleeve_uv(1,t),sleeve_uv(angular_u[j],t)]
                faces.append((previous[j],previous[(j+1)%len(root)],current[(j+1)%len(root)],current[j]));slots.append(1 if t>.88 else 0)
            previous=current
    if sleeveless:
        # Narrow sewn armhole bindings follow the open armscye, with no sleeve geometry.
        for column in (0,U):
            root=[front[row][column] for row in range(underarm_row,V+1)]+[back[row][column] for row in range(V-1,underarm_row-1,-1)]
            current=[]
            for j,index in enumerate(root):
                p=Vector(verts[index]);p.x-=math.copysign(.008,p.x)
                current.append(len(verts));verts.append(tuple(p));uv.append(panel_uv('collar',j/len(root),.9))
            for j in range(len(root)):
                k=(j+1)%len(root);face_uvs[len(faces)]=[panel_uv('collar',j/len(root),.7),panel_uv('collar',(j+1)/len(root),.7),panel_uv('collar',(j+1)/len(root),.9),panel_uv('collar',j/len(root),.9)]
                faces.append((root[j],root[k],current[k],current[j]));slots.append(1)
    # Neckline loop, split at center front for the collar stand and fall.
    left=U//2-neck_column; right=U//2+neck_column
    neckline=[front[V][c] for c in range(left,right+1)]+[back[V][c] for c in range(right,left-1,-1)]
    # Open the collar at centre front; the two fall tips are drafted separately.
    collar_path=neckline[neck_column:]+neckline[:neck_column+1]
    if blazer:
        # Jacket collar runs around the nape. Front V edges get separate
        # notched lapels rather than a shirt collar stretched to the waist.
        collar_path=[back[V][c] for c in range(right,left-1,-1)]
    previous=collar_path
    collar_start=len(verts)
    collar_rings=3 if category in ("T-Shirt","Jersey","Dress","Sleeveless Jersey") else 7
    for ring in range(1,collar_rings+1):
        t=ring/7
        current=[]
        for j,index in enumerate(collar_path):
            p=Vector(verts[index]); radial=Vector((p.x,p.y-cy,0)); radial.normalize()
            if collar_rings==3:
                q=p+radial*.002+Vector((0,0,t/(3/7)*.007))
            elif t<=.36:
                q=p+Vector((0,0,t/.36*(.008 if collar_rings==3 else .022)))+radial*.002
            else:
                f=(t-.36)/.64
                frontness=max(0,-radial.y)
                spread=.036+.018*frontness
                q=p+radial*(spread*f)+Vector((0,0,.022-f*(.030+.018*frontness)))
                if not blazer and j in (0,len(collar_path)-1):
                    q.x+=(1 if j==0 else -1)*.035*f
                    q.z-=.016*f
            current.append(len(verts));verts.append(tuple(q));uv.append(panel_uv('collar',j/(len(collar_path)-1),t))
        for j in range(len(collar_path)-1):
            if ring==1:
                face_uvs[len(faces)]=[panel_uv('collar',j/(len(collar_path)-1),0),panel_uv('collar',(j+1)/(len(collar_path)-1),0),panel_uv('collar',(j+1)/(len(collar_path)-1),t),panel_uv('collar',j/(len(collar_path)-1),t)]
            faces.append((previous[j],previous[j+1],current[j+1],current[j])); slots.append(1)
        previous=current
    shirt=mesh_object(f"{category.replace(' ','_')}_{sex}_{size}",verts,faces,uv,[cloth,trim],slots,seams)
    for face_index,coordinates in face_uvs.items():
        for loop_index,coordinate in zip(shirt.data.polygons[face_index].loop_indices,coordinates):
            shirt.data.uv_layers.active.data[loop_index].uv=coordinate
    shirt["garment_version"]="retail-panels-v2"
    shirt['uv_orientation_version']=2
    if blazer:shirt['construction_version']=2
    shirt["category"]=category;shirt["sex"]=sex;shirt["size"]=size
    shirt["construction"]="front/back panels, joined shoulders, shaped armscyes, sewn sleeve caps, collar stand and fall"
    pins=shirt.vertex_groups.new(name="SewingSupports")
    pins.add(list(range(len(verts))),.78,"REPLACE")
    pins.add(list(set(neckline+[front[V][0],front[V][U],back[V][0],back[V][U]])),1.0,"REPLACE")
    collar_supports=list(range(collar_start,len(verts)))
    pins.add(collar_supports,1.0,"REPLACE")
    clear_penetration(shirt,body,.012)
    if simulate:
        drape(shirt,body)
    else:
        weld_seams(shirt)
    # Thickness follows the cloth surface; there are no solid rectangular hems.
    clear_penetration(shirt,body,.009)
    lay_collar_on_shirt(shirt,neck.y)
    resolve_face_collisions(shirt,body)
    clean_panel_degeneracies(shirt)
    solid=shirt.modifiers.new("Woven cotton thickness 0.65 mm","SOLIDIFY");solid.thickness=.00065;solid.offset=0
    if category in ("Dress Shirt","Polo"):
        add_placket(shirt,front,verts,hem_z,neck_z,cy,front_depth,sex,short=category=="Polo")
    if style["sleeveVariant"]=="long":
        add_cuffs(shirt,bones,sex,body)
    if blazer:
        add_tailored_details(shirt,bones,waist)
    if dress:
        shirt["construction"]="fitted front/back bodice panels, open armscyes, A-line skirt flare, narrow neckline binding"
    elif sleeveless:
        shirt["construction"]="scoop-neck sports jersey, joined shoulder straps, open armscyes, sewn narrow neck and armhole bindings, curved front/back panels"
    elif short:
        shirt["construction"]=f"{category} front/back panels, sewn short sleeve caps, {'V neck binding' if category=='Jersey' else 'crew binding' if category=='T-Shirt' else 'folded collar and three-button placket'}"
    shirt["category"]="Dress";shirt["dressStyle"]=style["id"];shirt["size"]=size
    shirt["construction"]=style["construction"]
    add_dress_details(shirt,bones,style,seam_z,hem_z)
    return shirt,measurements


def add_dress_details(dress,bones,style,waist_z,hem_z):
    """Surface-following construction, with seams rather than painted markings."""
    surface=BVHTree.FromObject(dress,bpy.context.evaluated_depsgraph_get())
    thread=material('Construction_thread',(.32,.40,.45),fabric=False)
    def hit(x,z,back=False):
        p,n,i,d=surface.ray_cast(Vector((x,2 if back else -2,z)),Vector((0,-1 if back else 1,0)))
        return p+n*.0011 if p is not None else None
    def seam(name,points,radius=.00065):
        points=[p for p in points if p is not None]
        if len(points)<2:return
        data=bpy.data.curves.new(name,'CURVE');data.dimensions='3D'
        data.bevel_depth=radius;data.bevel_resolution=0;data.resolution_u=1
        poly=data.splines.new('POLY');poly.points.add(len(points)-1)
        for p,co in zip(poly.points,points):p.co=(*co,1)
        obj=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(obj)
        data.materials.append(thread);obj.parent=dress
        bpy.ops.object.select_all(action="DESELECT");bpy.context.view_layer.objects.active=obj;obj.select_set(True)
        bpy.ops.object.convert(target='MESH');obj.select_set(False)
    # Hem stitching follows the entire skirt; the solidify modifier closes the edge.
    bounds=[v.co for v in dress.data.vertices if abs(v.co.z-hem_z)<.035]
    width=max(abs(p.x) for p in bounds)
    for back in (False,True):
        seam('Turned_hem_stitch',[hit(width*(i/60*2-1)*.985,hem_z+.012,back) for i in range(61)])
    if style['construction']!='pockets' and style['id']!='polo':
        for back in (False,True):
            seam('Raised_waist_seam',[hit((i/60*2-1)*.29,waist_z,back) for i in range(61)])
    # Darts/princess lines contour the bust and taper into the natural waist.
    if style['construction'] in ('princess-seams','darts','waist-seam'):
        chest_z=bones['upperarm01.L'][2]-.095
        for back in (False,True):
            for sign in (-1,1):
                seam('Princess_seam' if style['construction']=='princess-seams' else 'Tailored_dart',[
                    hit(sign*(.075+.025*(i/32)),waist_z-.09+(chest_z-waist_z+.06)*i/32,back) for i in range(33)])
    if style['id'] in ('sheath','sleeveless-basic','a-line'):
        # A discreet back zipper, separate from printable fabric.
        seam('Concealed_back_zip',[hit(0,waist_z-.12+(bones['neck01'][2]-waist_z+.07)*i/45,True) for i in range(46)],.0012)
    if style['construction']=='pockets':
        for sign in (-1,1):
            seam('Patch_pocket_mouth',[hit(sign*(.07+i/24*.085),waist_z-.10) for i in range(25)],.001)
            for edge in (0,1):seam('Pocket_side',[hit(sign*(.07+edge*.085),waist_z-.10-i/24*.105) for i in range(25)])
            seam('Pocket_base',[hit(sign*(.07+i/24*.085),waist_z-.205) for i in range(25)])
    if style['construction'] in ('sash','buttons-sash','high-waist','waist-seam'):
        # Real narrow fabric band, mapped into the shared waistband allocation.
        vs,uv,fs=[],[],[]
        for i in range(65):
            angle=i/64*math.tau;radial=Vector((math.sin(angle),-math.cos(angle),0))
            for edge in (0,1):
                z=waist_z+(edge-.5)*.022
                p,n,idx,dist=surface.ray_cast(Vector((0,0,z))+radial*.36,-radial,.5)
                if p is None:raise RuntimeError('Sash surface missing')
                vs.append(tuple(p+n*.002));uv.append(panel_uv('waistband',i/64,edge))
            if i:fs.append(((i-1)*2,i*2,i*2+1,(i-1)*2+1))
        band=mesh_object('Sewn_waist_band',vs,fs,uv,[dress.data.materials[1]])
        band.parent=dress
        solid=band.modifiers.new('Folded sash thickness','SOLIDIFY');solid.thickness=.0008
    dress['detail_geometry']='sewn hem, waist/princess/dart lines, neckline binding; '+style['construction']


def render_dress(garment,directory,checker=False):
    studio();scene=bpy.context.scene;scene.render.resolution_x=scene.render.resolution_y=420
    scene.render.image_settings.file_format='PNG'
    scene.render.film_transparent=False
    if checker:set_texture('checker')
    points=[garment.matrix_world@Vector(c) for c in garment.bound_box]
    lo=min(p.z for p in points);hi=max(p.z for p in points)
    target=Vector((0,0,(lo+hi)/2));scale=max(hi-lo,max(p.x for p in points)-min(p.x for p in points))*1.22
    directory.mkdir(parents=True,exist_ok=True)
    for name,position in [('front',(0,-3,.06)),('side',(3,0,.08)),('back',(0,3,.06)),('three-quarter',(1.7,-3,.12))]:
        camera=scene.camera;camera.location=target+Vector(position)
        camera.rotation_euler=(target-camera.location).to_track_quat('-Z','Y').to_euler();camera.data.ortho_scale=scale
        scene.render.filepath=str(directory/f'{"checker" if checker else "plain"}_{name}.png')
        bpy.ops.render.render(write_still=True)


if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:];size=args[0];chosen=args[1] if len(args)>1 else 'all'
    for style in STYLES:
        if chosen!='all' and chosen!=style['id']:continue
        proof=ART/'validation'/f'{style["id"]}_female_{size}.json'
        if proof.exists() and '--force' not in args:
            old=json.loads(proof.read_text());target=ROOT/'public'/old['asset']['url'].lstrip('/')
            if target.exists() and old['asset']['sha256']==hashlib.sha256(target.read_bytes()).hexdigest():
                print('REUSED',style['id'],size,flush=True);continue
        clear_scene();body,bones=import_body('female');chart=grade_body(body,bones,'female',size)
        garment,measurements=build_dress(body,bones,size,style)
        validation=inspect_mesh(garment,body)
        if not validation['technical_pass']:raise RuntimeError(json.dumps(validation))
        bpy.ops.wm.save_as_mainfile(filepath=str(ART/'sources'/f'{style["id"]}_female_{size}.blend'),compress=True)
        asset=export_objects([garment]+list(garment.children_recursive),OUT/'glb'/f'dress_{style["id"]}_female_{size}.glb')
        record={'style':style['id'],'sex':'female','size':size,'asset':asset,'validation':validation,'grading':chart}
        proof.write_text(json.dumps(record,indent=2))
        if '--render' in args:render_dress(garment,ART/'renders'/f'{style["id"]}_{size}');render_dress(garment,ART/'renders'/f'{style["id"]}_{size}',True)
        print('DRESS_COMPLETE',style['id'],size,flush=True)
