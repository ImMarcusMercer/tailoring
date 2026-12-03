"""Panel-based garment construction, offline draping, export and visual QA.

Run with Blender 4.2+: blender --background --python quality_garments.py -- audit
The original source mannequins and all v1 URLs are preserved.
"""
import argparse
import json
import math
import os
from pathlib import Path
import sys

import bpy
import bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public/assets/3d/v2"
ART = ROOT / "artifacts/garment-quality"
SIZES = ("XS", "S", "M", "L", "XL", "XXL")
CATEGORIES = ("Dress Shirt", "Polo", "T-Shirt", "Jersey", "Blazer", "Pants", "Dress")
ATLAS=json.loads((ROOT/'lib/garment-atlas-layout.json').read_text())


def panel_uv(name,u,v):
    x,y,w,h=ATLAS[name]
    return (x+u*w,y+v*h)
for folder in (OUT, ART, OUT / "glb", ART / "sources", ART / "renders"):
    folder.mkdir(parents=True, exist_ok=True)


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for blocks in (bpy.data.meshes, bpy.data.curves, bpy.data.materials):
        for block in list(blocks):
            if block.users == 0:
                blocks.remove(block)
    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.context.scene.unit_settings.scale_length = 1
    bpy.context.preferences.filepaths.save_version = 0


def material(name, color, fabric=True):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = next(node for node in mat.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Metallic"].default_value = 0
    shader.inputs["Roughness"].default_value = 0.88 if fabric else 0.68
    if fabric:
        shader.inputs["Sheen Weight"].default_value = 0.22
        noise = mat.node_tree.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 850
        noise.inputs["Detail"].default_value = 1
        bump = mat.node_tree.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.14
        bump.inputs["Distance"].default_value = 0.00024
        mat.node_tree.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        mat.node_tree.links.new(bump.outputs["Normal"], shader.inputs["Normal"])
        normal_path=OUT/'textures'/'cotton-normal.png'
        if normal_path.exists():
            tex=mat.node_tree.nodes.new('ShaderNodeTexImage');tex['texture_role']='fabric-normal';tex.image=bpy.data.images.load(str(normal_path),check_existing=True)
            tex.image.colorspace_settings.name='Non-Color'
            mapping=mat.node_tree.nodes.new('ShaderNodeMapping');mapping.inputs['Scale'].default_value=(128,128,1)
            coords=mat.node_tree.nodes.new('ShaderNodeTexCoord');mat.node_tree.links.new(coords.outputs['UV'],mapping.inputs['Vector'])
            mat.node_tree.links.new(mapping.outputs['Vector'],tex.inputs['Vector'])
            normal=mat.node_tree.nodes.new('ShaderNodeNormalMap');normal.inputs['Strength'].default_value=.18
            mat.node_tree.links.new(tex.outputs['Color'],normal.inputs['Color']);mat.node_tree.links.new(normal.outputs['Normal'],shader.inputs['Normal'])
    return mat


def import_body(sex):
    path = ROOT / "models" / f"{sex}-base-mesh-base_{sex}.glb"
    bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()
    imported = list(bpy.context.selected_objects)
    armatures = [obj for obj in imported if obj.type == "ARMATURE"]
    bones = {}
    for armature in armatures:
        for bone in armature.pose.bones:
            bones[bone.name] = list(armature.matrix_world @ bone.matrix.translation)
    depsgraph = bpy.context.evaluated_depsgraph_get()
    vertices, faces, arm_weights = [], [], []
    for obj in imported:
        if obj.type != "MESH":
            continue
        evaluated = obj.evaluated_get(depsgraph)
        mesh = evaluated.to_mesh()
        offset = len(vertices)
        vertices.extend(tuple(obj.matrix_world @ v.co) for v in mesh.vertices)
        arm_groups={group.index for group in obj.vertex_groups if any(part in group.name for part in ('upperarm','lowerarm','wrist','finger','thumb','hand','palm'))}
        arm_weights.extend(min(1,sum(group.weight for group in vertex.groups if group.group in arm_groups)) for vertex in mesh.vertices)
        faces.extend(tuple(offset + i for i in p.vertices) for p in mesh.polygons)
        evaluated.to_mesh_clear()
    floor = min(v[2] for v in vertices)
    vertices = [(x, y, z - floor) for x, y, z in vertices]
    bones = {name: [p[0], p[1], p[2] - floor] for name, p in bones.items()}
    for obj in imported:
        if obj.name in bpy.data.objects:
            bpy.data.objects.remove(obj, do_unlink=True)
    mesh = bpy.data.meshes.new(f"{sex}_source_pose")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    weights=mesh.attributes.new('SourceArmBlend','FLOAT','POINT')
    weights.data.foreach_set('value',arm_weights)
    body = bpy.data.objects.new(f"Mannequin_{sex}", mesh)
    bpy.context.collection.objects.link(body)
    body.data.materials.append(material("Mannequin", (0.24, 0.29, 0.34), False))
    for face in mesh.polygons:
        face.use_smooth = True
    return body, bones


def hull(points):
    points = sorted(set(points))
    if len(points) < 3:
        return points
    def cross(o, a, b):
        return (a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0])
    low, high = [], []
    for p in points:
        while len(low) > 1 and cross(low[-2], low[-1], p) <= 0:
            low.pop()
        low.append(p)
    for p in reversed(points):
        while len(high) > 1 and cross(high[-2], high[-1], p) <= 0:
            high.pop()
        high.append(p)
    return low[:-1] + high[:-1]


def section(body, z, width=0.27):
    mesh = body.data
    mesh.calc_loop_triangles()
    coordinates = np.empty(len(mesh.vertices)*3, dtype=np.float32)
    mesh.vertices.foreach_get("co", coordinates)
    coordinates = coordinates.reshape(-1, 3)
    indices = np.empty(len(mesh.loop_triangles)*3, dtype=np.int32)
    mesh.loop_triangles.foreach_get("vertices", indices)
    triangles = coordinates[indices.reshape(-1, 3)]
    triangles = triangles[(triangles[:,:,2].min(axis=1) < z) & (triangles[:,:,2].max(axis=1) > z)]
    graph, points = {}, {}
    for triangle in triangles:
        intersections = []
        for a, b in ((triangle[0],triangle[1]),(triangle[1],triangle[2]),(triangle[2],triangle[0])):
            if (a[2]-z)*(b[2]-z) < 0:
                t = (z-a[2])/(b[2]-a[2])
                p = a+(b-a)*t
                key = (round(float(p[0]),5), round(float(p[1]),5))
                points[key] = key
                intersections.append(key)
        if len(intersections) == 2:
            a,b = intersections
            graph.setdefault(a,set()).add(b)
            graph.setdefault(b,set()).add(a)
    components = []
    unseen = set(graph)
    while unseen:
        stack = [unseen.pop()]
        component = set(stack)
        while stack:
            for p in graph[stack.pop()]:
                if p in unseen:
                    unseen.remove(p); component.add(p); stack.append(p)
        if min(p[0] for p in component) < 0 < max(p[0] for p in component):
            components.append(component)
    curve = hull(max(components, key=len)) if components else hull([(v.co.x,v.co.y) for v in mesh.vertices if abs(v.co.z-z)<0.008 and abs(v.co.x)<width])
    perimeter = sum(math.dist(p, curve[(i+1)%len(curve)]) for i, p in enumerate(curve)) if curve else 0
    return {"height_m": z, "circumference_m": perimeter, "half_width_m": max(abs(p[0]) for p in curve), "front_m": min(p[1] for p in curve), "back_m": max(p[1] for p in curve)}


def base_measurements(body, bones, sex):
    cached=body.get('measured_preview_block')
    if cached:return json.loads(cached)
    shoulder = Vector(bones["upperarm01.L"])
    hip = Vector(bones["upperleg01.L"])
    waist_z = bones["spine04"][2]
    hip_sections=[section(body,hip.z+offset,0.27) for offset in (-.12,-.08,-.04,0,.04)]
    hips=dict(max(hip_sections,key=lambda item:item["circumference_m"]))
    hips["half_width_m"]=max(item["half_width_m"] for item in hip_sections)
    hips["front_m"]=min(item["front_m"] for item in hip_sections)
    hips["back_m"]=max(item["back_m"] for item in hip_sections)
    result = {
        "height_m": max(v.co.z for v in body.data.vertices),
        "shoulder_joint_width_m": abs(shoulder.x)*2,
        "arm_length_m": sum((Vector(bones[a])-Vector(bones[b])).length for a,b in (("upperarm01.L","lowerarm01.L"),("lowerarm01.L","wrist.L"))),
        # Bust is above the under-bust plane on the supplied female body.
        # Stay below the plane where the arms join the torso contour.
        "chest": section(body, shoulder.z-(0.085 if sex=='female' else 0.14), 0.235 if sex == "female" else 0.265),
        "waist": section(body, waist_z, 0.23),
        "hip": hips,
    }
    body['measured_preview_block']=json.dumps(result)
    return result


def audit():
    result = {"units": "meters", "coordinates": "Blender Z-up, front=-Y; GLB Y-up, front=+Z", "grading_status": "provisional default; replace with shop chart", "bodies": {}}
    for sex in ("male", "female"):
        clear_scene()
        body, bones = import_body(sex)
        measurements = base_measurements(body, bones, sex)
        result["bodies"][sex] = {"source": f"models/{sex}-base-mesh-base_{sex}.glb", "measurements": measurements, "landmarks": bones, "vertices": len(body.data.vertices), "faces": len(body.data.polygons)}
    (ART / "mannequin-audit.json").write_text(json.dumps(result, indent=2))
    print("MANNEQUIN_AUDIT", json.dumps({sex: data["measurements"] for sex, data in result["bodies"].items()}), flush=True)
    return result


def interpolate(points, t):
    """Smooth scalar fitting curve through sewing landmarks."""
    for i in range(len(points)-1):
        a,b = points[i], points[i+1]
        if b[0]<=a[0]:continue
        if t <= b[0]:
            f = max(0,min(1,(t-a[0])/(b[0]-a[0])))
            f = f*f*(3-2*f)
            return a[1]*(1-f)+b[1]*f
    return points[-1][1]


def mesh_object(name, vertices, faces, uvs, mats, slots=None, edges=()):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, list(edges), faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for mat in mats:
        mesh.materials.append(mat)
    layer = mesh.uv_layers.new(name="GarmentAtlas")
    for polygon in mesh.polygons:
        polygon.use_smooth = True
        if slots:
            polygon.material_index = slots[polygon.index]
        for loop_index in polygon.loop_indices:
            layer.data[loop_index].uv = uvs[mesh.loops[loop_index].vertex_index]
    bm = bmesh.new(); bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh); bm.free()
    return obj


def build_oxford(body, bones, sex, size="M", simulate=True, category="Dress Shirt"):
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
    sleeveless = category == "Sleeveless Jersey"
    short = category in ("Polo", "T-Shirt", "Jersey", "Sleeveless Jersey")
    dress = category == "Dress"
    blazer = category == "Blazer"
    hem_z = Vector(bones["upperleg01.L"]).z - (.35 if dress else .16 if blazer else .08 if short else .13)
    shoulder_z = shoulder.z+0.018
    neck_z = neck.z-0.012
    half_width = [(hem_z,hip["half_width_m"]+(.13 if dress else .030)),(waist["height_m"],waist["half_width_m"]+(.022 if dress or blazer else .033)),(chest["height_m"],chest["half_width_m"]+0.027),(shoulder_z,abs(shoulder.x)+0.026)]
    half_width.sort()
    cy = (waist["front_m"]+waist["back_m"])*0.5
    widths = lambda z: interpolate(half_width,z)
    chest_front=min(section(body,shoulder.z-offset,.25)["front_m"] for offset in (.09,.13,.17,.21))
    front_depth = lambda z: interpolate([(hem_z,abs(hip["front_m"]-cy)+(.070 if dress else .023)),(waist["height_m"],abs(waist["front_m"]-cy)+0.025),(chest["height_m"],abs(chest_front-cy)+0.038),(shoulder_z-.06,abs(chest_front-cy)+0.038),(neck_z,0.09)],z)
    back_depth = lambda z: interpolate([(hem_z,abs(hip["back_m"]-cy)+(.085 if dress else .055)),(waist["height_m"],abs(waist["back_m"]-cy)+0.045),(chest["height_m"],abs(chest["back_m"]-cy)+0.035),(neck_z,0.075)],z)
    U,V = 48,40
    neck_column = 8 if sleeveless else 5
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
                if dress:fold+=.0045*math.sin(u*math.pi*4+.3)*(1-v)**2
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
                    drop = (.025 if sleeveless else .004) if back else (.105 if sleeveless else .075 if category=="Jersey" else .035 if category in ("T-Shirt","Dress") else .025)
                    edge_z=neck_z-drop*(1-min(1,n/neck_fraction)) if n<=neck_fraction else neck_z+(shoulder_z-neck_z)*(n-neck_fraction)/(1-neck_fraction)
                    if (category=='T-Shirt' or sleeveless) and not back and n<=neck_fraction:
                        edge_z=neck_z-drop*math.sqrt(max(0,1-(n/neck_fraction)**2))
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
    for column,side in (() if dress or sleeveless else ((0,"R"),(U,"L"))):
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
        for ring in range(1,35):
            t=ring/34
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
                    face_uvs[len(faces)]=[sleeve_uv(angular_u[j],t-1/34),sleeve_uv(1,t-1/34),sleeve_uv(1,t),sleeve_uv(angular_u[j],t)]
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
    subdivision=shirt.modifiers.new("Panel surface refinement","SUBSURF");subdivision.levels=1;subdivision.render_levels=1
    bpy.context.view_layer.objects.active=shirt
    bpy.ops.object.modifier_apply(modifier=subdivision.name)
    clear_penetration(shirt,body,.009)
    lay_collar_on_shirt(shirt,neck.y)
    resolve_face_collisions(shirt,body)
    clean_panel_degeneracies(shirt)
    solid=shirt.modifiers.new("Woven cotton thickness 0.65 mm","SOLIDIFY");solid.thickness=.00065;solid.offset=0
    if category in ("Dress Shirt","Polo"):
        add_placket(shirt,front,verts,hem_z,neck_z,cy,front_depth,sex,short=category=="Polo")
    if category in ("Dress Shirt","Blazer"):
        add_cuffs(shirt,bones,sex,body)
    if blazer:
        add_tailored_details(shirt,bones,waist)
    if dress:
        shirt["construction"]="fitted front/back bodice panels, open armscyes, A-line skirt flare, narrow neckline binding"
    elif sleeveless:
        shirt["construction"]="scoop-neck sports jersey, joined shoulder straps, open armscyes, sewn narrow neck and armhole bindings, curved front/back panels"
    elif short:
        shirt["construction"]=f"{category} front/back panels, sewn short sleeve caps, {'V neck binding' if category=='Jersey' else 'crew binding' if category=='T-Shirt' else 'folded collar and three-button placket'}"
    return shirt,measurements


def arm_radius(body,center,axis):
    tree=BVHTree.FromObject(body,bpy.context.evaluated_depsgraph_get())
    tangent=axis.normalized()
    normal=Vector((0,-1,0));normal=(normal-tangent*normal.dot(tangent)).normalized()
    other=tangent.cross(normal)
    distances=[]
    for i in range(12):
        direction=normal*math.cos(i*math.tau/12)+other*math.sin(i*math.tau/12)
        point,n,index,distance=tree.ray_cast(center,direction,.15)
        if point is not None:distances.append(distance)
    return max(.025,min(.085,max(distances,default=.055)))


def weld_seams(obj):
    bm=bmesh.new();bm.from_mesh(obj.data)
    # Explicit sewing edges identify the corresponding panel vertices. Merge
    # those pairs even when an ease fold put them a few mm apart; never merge
    # unrelated adjacent cloth rows by proximity.
    bm.verts.ensure_lookup_table()
    parents={v:v for v in bm.verts}
    def root(v):
        while parents[v]!=v:
            parents[v]=parents[parents[v]];v=parents[v]
        return v
    for edge in bm.edges:
        if not edge.link_faces:
            a,b=map(root,edge.verts)
            if a!=b:parents[b]=a
    clusters={}
    for v in bm.verts:clusters.setdefault(root(v),[]).append(v)
    mapping={}
    for target,group in clusters.items():
        if len(group)>1:
            target.co=sum((v.co for v in group),Vector())/len(group)
            mapping.update({v:target for v in group if v!=target})
    if mapping:bmesh.ops.weld_verts(bm,targetmap=mapping)
    # Only identical seam pairs may merge. A broad merge distance collapses
    # nearby sleeve-cap rows on the smaller body and creates branching edges.
    bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.000001)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(obj.data);bm.free()


def clear_penetration(garment,body,clearance=.009):
    tree=BVHTree.FromObject(body,bpy.context.evaluated_depsgraph_get())
    corrected=0
    for vertex in garment.data.vertices:
        point,normal,index,distance=tree.find_nearest(vertex.co)
        if point is not None and (vertex.co-point).dot(normal)<clearance:
            vertex.co=point+normal*clearance
            corrected+=1
    garment.data.update()
    garment["collision_corrected_vertices"]=corrected
    return corrected


def resolve_face_collisions(garment,body,clearance=.004):
    """Keep panel interiors outside the body, not just corner vertices."""
    mesh=garment.data
    tree=BVHTree.FromObject(body,bpy.context.evaluated_depsgraph_get())
    for iteration in range(8):
        corrections={};count=0
        for face in mesh.polygons:
            center=sum((mesh.vertices[i].co for i in face.vertices),Vector())/len(face.vertices)
            point,normal,index,distance=tree.find_nearest(center)
            signed=(center-point).dot(normal)
            if signed<clearance:
                delta=normal*(clearance-signed+.001)
                for i in face.vertices:
                    corrections.setdefault(i,[]).append(delta)
                count+=1
        if not count:break
        for index,deltas in corrections.items():mesh.vertices[index].co+=sum(deltas,Vector())/len(deltas)
        clear_penetration(garment,body,clearance+.001)
    mesh.update()


def clean_panel_degeneracies(garment):
    bm=bmesh.new();bm.from_mesh(garment.data)
    bmesh.ops.dissolve_degenerate(bm,dist=.00001,edges=list(bm.edges))
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(garment.data);bm.free();garment.data.update()


def drape(shirt,body):
    # Join drafted seam pairs before relaxing the sewn garment. Coincident
    # unjoined collar vertices otherwise fight self collision and explode.
    weld_seams(shirt)
    collision=body.modifiers.new("Mannequin collision","COLLISION")
    body.collision.thickness_outer=.0025
    cloth=shirt.modifiers.new("Offline sewn cotton drape","CLOTH")
    settings=cloth.settings
    settings.quality=12;settings.mass=.18;settings.time_scale=.25;settings.tension_stiffness=22;settings.compression_stiffness=22;settings.shear_stiffness=12;settings.bending_stiffness=.35
    settings.use_sewing_springs=True;settings.sewing_force_max=8
    settings.vertex_group_mass="SewingSupports"
    cloth.collision_settings.use_collision=True
    cloth.collision_settings.distance_min=.003
    cloth.collision_settings.use_self_collision=True
    cloth.collision_settings.self_distance_min=.0008
    cloth.point_cache.frame_start=1;cloth.point_cache.frame_end=16
    bpy.context.scene.frame_set(1)
    for frame in range(2,17):
        bpy.context.scene.frame_set(frame)
        print("CLOTH_FRAME",frame,flush=True)
    bpy.context.view_layer.objects.active=shirt
    bpy.ops.object.modifier_apply(modifier=cloth.name)
    shirt["cloth_bake"]="16 offline frames; prejoined sewing seams; gravity; body and self collision; supported collar"
    weld_seams(shirt)
    clear_penetration(shirt,body,.010)


def lay_collar_on_shirt(shirt,neck_y):
    mesh=shirt.data;uv=mesh.uv_layers.active.data
    surface_faces=[];fall_vertices=set()
    for face in mesh.polygons:
        v=sum(uv[i].uv.y for i in face.loop_indices)/len(face.loop_indices)
        if v<.585:surface_faces.append(tuple(face.vertices))
        mean_u=sum(uv[i].uv.x for i in face.loop_indices)/len(face.loop_indices)
        if .63<v<.69 and mean_u>.515:fall_vertices.update(face.vertices)
    surface=BVHTree.FromPolygons([v.co.copy() for v in mesh.vertices],surface_faces)
    for index in fall_vertices:
        vertex=mesh.vertices[index]
        front=vertex.co.y<neck_y
        point,normal,face,distance=surface.ray_cast(Vector((vertex.co.x,-2 if front else 2,vertex.co.z)),Vector((0,1 if front else -1,0)))
        if point is not None:
            if front:vertex.co.y=min(vertex.co.y,point.y-.0018)
            else:vertex.co.y=max(vertex.co.y,point.y+.0018)
    mesh.update()


def add_placket(shirt,front,vertices,hem_z,neck_z,cy,depth,sex,short=False):
    # Sewn narrow fabric strip, with a UV region distinct from the body panels.
    vs,fs,uv=[],[],[]
    surface=BVHTree.FromObject(shirt,bpy.context.evaluated_depsgraph_get())
    def surface_y(x,z):
        point,normal,index,distance=surface.ray_cast(Vector((x,-2,z)),Vector((0,1,0)))
        return point.y-.0012 if point else cy-depth(z)-.0015
    panel_hem=hem_z
    if short:hem_z=neck_z-.20
    for row in range(45):
        t=row/44;z=hem_z+.015+t*(neck_z-.025-hem_z-.015)
        for col in range(3):
            x=(col-1)*.013
            closest=min(range(len(front)),key=lambda index:abs(vertices[front[index][len(front[index])//2]][2]-z))
            half=max(.10,abs(vertices[front[closest][-1]][0]))
            vs.append((x,surface_y(x,z),z));uv.append((.25+math.asin(max(-1,min(1,x/half)))/(2*math.pi),(z-panel_hem)/(neck_z-panel_hem)*.58))
        if row:
            for col in range(2):
                a=(row-1)*3+col;fs.append((a,a+1,a+4,a+3))
    strip=mesh_object("Oxford_Button_Placket",vs,fs,uv,[shirt.data.materials[1]])
    solid=strip.modifiers.new("Placket folded cotton","SOLIDIFY");solid.thickness=.0008
    strip.parent=shirt
    for i in range(3 if short else 7):
        z=neck_z-.045-i*(.055 if short else .076)
        if z<hem_z+.035: continue
        button((0,surface_y(0,z)-.0015,z),shirt)


def button(position,parent,normal=None):
    vertices,faces,uv=[],[],[]
    rotation=Vector((0,-1,0)).rotation_difference(normal.normalized()) if normal is not None else None
    for ring,(radius,offset) in enumerate(((.001,.0006),(.002,.0007),(.0045,.0015),(.0052,.0012),(.0052,0))):
        for j in range(20):
            a=j/20*math.tau
            local=Vector((math.cos(a)*radius,-offset,math.sin(a)*radius))
            if rotation:local=rotation@local
            vertices.append(tuple(Vector(position)+local));uv.append((j/20,ring/4))
        if ring:
            for j in range(20):
                a=(ring-1)*20+j;b=(ring-1)*20+(j+1)%20;c=ring*20+(j+1)%20;d=ring*20+j
                faces.append((a,b,c,d))
    obj=mesh_object("Oxford_Button",vertices,faces,uv,[material("Mother_of_pearl",(.72,.74,.73),False)])
    obj.parent=parent
    return obj


def add_cuffs(shirt,bones,sex,body):
    for side in ("L","R"):
        wrist=Vector(bones[f"wrist.{side}"])
        elbow=Vector(bones[f"lowerarm02.{side}"])
        axis=(wrist-elbow).normalized()
        normal=Vector((0,-1,0));normal=(normal-axis*normal.dot(axis)).normalized()
        cross=axis.cross(normal).normalized()
        radius=arm_radius(body,wrist,axis)+.0154
        vs,fs,uv=[],[],[]
        for row in range(7):
            t=row/6
            center=wrist-axis*(.052*(1-t))
            for j in range(33):
                a=j/32*math.tau
                point=center+(normal*math.cos(a)+cross*math.sin(a))*(radius+.0006*math.sin(t*math.pi))
                vs.append(tuple(point));uv.append(panel_uv('leftCuff' if side=='L' else 'rightCuff',j/32,t))
                if row and j:
                    k=(row-1)*33+j-1;fs.append((k,k+1,k+34,k+33))
        cuff=mesh_object(f"Oxford_Cuff_{side}",vs,fs,uv,[shirt.data.materials[1]])
        thickness=cuff.modifiers.new("Folded cuff cotton 1.2 mm","SOLIDIFY");thickness.thickness=.0012
        cuff.parent=shirt
        button(wrist-axis*.026+normal*(radius+.002),shirt,normal)


def studio():
    scene=bpy.context.scene
    try: scene.render.engine="BLENDER_EEVEE_NEXT"
    except TypeError: scene.render.engine="CYCLES";scene.cycles.samples=12
    if hasattr(scene,"eevee") and hasattr(scene.eevee,"taa_render_samples"):scene.eevee.taa_render_samples=16
    scene.render.resolution_x=640;scene.render.resolution_y=640;scene.render.resolution_percentage=100
    scene.render.image_settings.file_format="PNG"
    scene.world=bpy.data.worlds.new("Soft studio")
    scene.world.use_nodes=True
    world=next(node for node in scene.world.node_tree.nodes if node.type=="BACKGROUND")
    world.inputs["Color"].default_value=(.10,.12,.15,1);world.inputs["Strength"].default_value=.30
    for name,position,power,size in (("Key",(2,-3,3),120,3),("Fill",(-2,-1.5,2),70,2.5),("Rim",(1,2,3),160,2)):
        data=bpy.data.lights.new(name,"AREA");data.energy=power;data.shape="DISK";data.size=size
        obj=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(obj);obj.location=position
        obj.rotation_euler=(Vector((0,0,1.15))-obj.location).to_track_quat("-Z","Y").to_euler()
    data=bpy.data.cameras.new("Garment inspection");data.type="ORTHO"
    camera=bpy.data.objects.new("Garment inspection",data);bpy.context.collection.objects.link(camera);scene.camera=camera
    frame_editable_camera()
    return camera


def frame_editable_camera():
    """Store a useful default inspection camera in every editable source."""
    scene=bpy.context.scene;camera=scene.camera
    garment=next((obj for obj in scene.objects if obj.type=='MESH' and obj.get('category')),None)
    if camera is None or garment is None:return
    bpy.context.view_layer.update()
    bounds=[garment.matrix_world@Vector(corner) for corner in garment.bound_box]
    low=Vector(tuple(min(p[i] for p in bounds) for i in range(3)))
    high=Vector(tuple(max(p[i] for p in bounds) for i in range(3)))
    target=(low+high)/2
    camera.location=target+Vector((2,-3,.35))
    camera.rotation_euler=(target-camera.location).to_track_quat('-Z','Y').to_euler()
    camera.data.ortho_scale=max(high-low)*1.35


def render_views(shirt,bones,directory,condition="plain",resolution=640,jpeg=False):
    camera=bpy.context.scene.camera or studio()
    scene=bpy.context.scene;scene.render.resolution_x=resolution;scene.render.resolution_y=resolution
    directory=Path(directory);directory.mkdir(parents=True,exist_ok=True)
    bounds=[shirt.matrix_world@Vector(corner) for corner in shirt.bound_box]
    target=Vector((0,0,(min(p.z for p in bounds)+max(p.z for p in bounds))/2))
    views=[("front",(0,-3,.10),target,1.22),("back",(0,3,.10),target,1.22),("left",(-3,0,.1),target,1.22),("right",(3,0,.1),target,1.22),("front-three-quarter",(2,-3,.35),target,1.22),("back-three-quarter",(-2,3,.35),target,1.22),
        ("collar",(.15,-3,.6),Vector(bones["neck01"])-Vector((0,0,.035)),.36),
        ("shoulder-armpit",(2,-3,.35),Vector(bones["upperarm01.L"])-Vector((0,0,.06)),.47),
        ("cuffs-hem",(.5,-3,.15),Vector((0,-.04,Vector(bones["upperleg01.L"]).z-.04)),.92)]
    if shirt.get('category') in ('Pants','Shorts'):
        views[-3:]=[("collar",(.15,-3,.6),Vector((0,-.02,bones['spine04'][2]-.025)),.45),("shoulder-armpit",(2,-3,.35),Vector((0,0,bones['upperleg01.L'][2]-.08)),.48),("cuffs-hem",(.5,-3,.15),Vector((0,0,.20)),.68)]
    if shirt.get('category')=='Shorts':
        views[-1]=("cuffs-hem",(.5,-3,.15),Vector((0,0,min(p.z for p in bounds)+.025)),.65)
    elif shirt.get('category')=='Dress':
        views[-1]=("cuffs-hem",(.5,-3,.15),Vector((0,0,Vector(bones['upperleg01.L']).z-.30)),.85)
    if resolution<=256 or jpeg:
        scene.render.image_settings.file_format='JPEG';scene.render.image_settings.quality=90
    for name,direction,focus,scale in views:
        camera.location=focus+Vector(direction)
        camera.rotation_euler=(focus-camera.location).to_track_quat("-Z","Y").to_euler()
        camera.data.ortho_scale=scale
        scene.render.filepath=str(directory/f"{condition}_{name}.{'jpg' if resolution<=256 or jpeg else 'png'}")
        bpy.ops.render.render(write_still=True)
        proof=bpy.data.images.load(scene.render.filepath,check_existing=False)
        pixels=np.empty(len(proof.pixels),dtype=np.float32);proof.pixels.foreach_get(pixels)
        bpy.data.images.remove(proof)
        if not len(pixels) or pixels.reshape(-1,4)[:,:3].max()<.02 or pixels.reshape(-1,4)[:,:3].std()<.005:
            raise RuntimeError(f'Empty inspection render rejected: {scene.render.filepath}')
        print("RENDERED",shirt.name,condition,name,flush=True)


def benchmark(sex="male",simulate=True):
    clear_scene();body,bones=import_body(sex)
    shirt,measurements=build_oxford(body,bones,sex,simulate=simulate)
    studio()
    output=ART/"sources"/f"oxford_{sex}_M.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(output),compress=True)
    for condition in ("plain","checker","pattern","jersey-reference","ai"):
        set_texture(condition)
        render_views(shirt,bones,ART/"renders"/f"oxford_{sex}_M",condition,resolution=384)
    print("OXFORD_BENCHMARK_SAVED",output,flush=True)
    return shirt


def set_texture(condition):
    files={"checker":"atlas-checker.png","pattern":"atlas-pattern.png","jersey-reference":"atlas-jersey-reference.png","ai":"atlas-ai.png"}
    image=bpy.data.images.load(str(ART/"fixtures"/files[condition]),check_existing=True) if condition in files else None
    for name in ("Fabric_Atlas","Fabric_Trim"):
        mat=bpy.data.materials.get(name)
        if not mat:continue
        shader=next(node for node in mat.node_tree.nodes if node.type=="BSDF_PRINCIPLED")
        for link in list(shader.inputs["Base Color"].links):mat.node_tree.links.remove(link)
        if image:
            nodes=[node for node in mat.node_tree.nodes if node.type=="TEX_IMAGE" and node.get('texture_role')!='fabric-normal']
            tex=nodes[0] if nodes else mat.node_tree.nodes.new("ShaderNodeTexImage")
            tex.image=image;tex.interpolation="Linear"
            mat.node_tree.links.new(tex.outputs["Color"],shader.inputs["Base Color"])


if __name__ == "__main__":
    arguments = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else ["audit"]
    if arguments[0] == "audit":
        audit()
    elif arguments[0] == "benchmark":
        benchmark(arguments[1] if len(arguments)>1 else "male", "--no-sim" not in arguments)
