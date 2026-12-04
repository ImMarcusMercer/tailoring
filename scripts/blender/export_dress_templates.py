"""Generate template guides/masks from actual final GLB UV triangles, not drawings.
No geometry is changed. Physical panel dimensions are approximate UV derivative
calibrations, explicitly labelled provisional and local to a panel centre.
"""
import json,struct,hashlib,math,sys
from collections import defaultdict
from pathlib import Path
from PIL import Image,ImageDraw,ImageFilter
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/3d/studio';OUT.mkdir(parents=True,exist_ok=True)
LAYOUT=json.loads((ROOT/'lib/garment-atlas-layout.json').read_text());VERSION='retail-panels-v2-uv1'
def glb(path):
    data=path.read_bytes();length=struct.unpack_from('<I',data,12)[0];j=json.loads(data[20:20+length]);offset=28+length
    def acc(i):
        a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];width={'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']];fmt={5126:'f',5125:'I',5123:'H'}[a['componentType']];step=struct.calcsize(fmt)*width;stride=v.get('byteStride',step);start=offset+v.get('byteOffset',0)+a.get('byteOffset',0)
        return [struct.unpack_from('<'+fmt*width,data,start+k*stride) for k in range(a['count'])]
    return j,acc
STYLES=json.loads((ROOT/'public/assets/3d/dresses/styles.json').read_text())
manifest={'variants':[json.loads(p.read_text()) for p in sorted((ROOT/'artifacts/dresses/validation').glob('*.json'))]}
registry={'templates':[]}
for style in STYLES:
    category='Dress'
    slug=style['uvTemplateId'];directory=OUT/slug;directory.mkdir(exist_ok=True)
    records=[r for r in manifest['variants'] if r['style']==style['id']];variants={};canonical=[]
    for record in records:
        j,acc=glb(ROOT/'public'/record['asset']['url'].lstrip('/'));tris=[]
        for mesh in j['meshes']:
            for p in mesh['primitives']:
                material=j['materials'][p['material']].get('name','')
                if not material.startswith('Fabric_'):continue
                pos=acc(p['attributes']['POSITION']);uv=acc(p['attributes']['TEXCOORD_0']);idx=[x[0] for x in acc(p['indices'])]
                for k in range(0,len(idx),3):
                    ids=idx[k:k+3];t=[uv[i] for i in ids];area=abs((t[1][0]-t[0][0])*(t[2][1]-t[0][1])-(t[2][0]-t[0][0])*(t[1][1]-t[0][1]))
                    if area>1e-10:tris.append((t,[pos[i] for i in ids]))
        fit_mask=Image.new('L',(2048,2048));fit_draw=ImageDraw.Draw(fit_mask)
        for triangle,_ in tris:fit_draw.polygon([(round(p[0]*2048),round(p[1]*2048)) for p in triangle],fill=255)
        fit_directory=directory/'boundaries';fit_directory.mkdir(exist_ok=True)
        fit_rgba=Image.new('RGBA',(2048,2048),'white');fit_rgba.putalpha(fit_mask.filter(ImageFilter.MaxFilter(9)))
        fit_rgba.save(fit_directory/(record['sex']+'_'+record['size']+'-bleed-mask.png'),optimize=True)
        dimensions={}
        for name,(u,v,w,h) in LAYOUT.items():
            x,y=u,1-v-h;near=[]
            for t,p in tris:
                cx=sum(q[0] for q in t)/3;cy=sum(q[1] for q in t)/3
                if x+w*.25<cx<x+w*.75 and y+h*.25<cy<y+h*.75:
                    du1=t[1][0]-t[0][0];dv1=t[1][1]-t[0][1];du2=t[2][0]-t[0][0];dv2=t[2][1]-t[0][1];det=du1*dv2-du2*dv1
                    if abs(det)<1e-10:continue
                    a=[p[1][i]-p[0][i] for i in range(3)];b=[p[2][i]-p[0][i] for i in range(3)]
                    wu=math.sqrt(sum(((a[i]*dv2-b[i]*dv1)/det)**2 for i in range(3)))*w*100;hv=math.sqrt(sum(((b[i]*du1-a[i]*du2)/det)**2 for i in range(3)))*h*100
                    if 1<wu<200 and 1<hv<250:near.append((wu,hv))
            dimensions[name]=[round(sorted(q[0] for q in near)[len(near)//2],2),round(sorted(q[1] for q in near)[len(near)//2],2)] if near else [30,50]
        variants[record['sex']+'_'+record['size']]={'asset':record['asset']['url'],'sha256':record['asset']['sha256'],'panelCm':dimensions,'triangles':sum(len(acc(p['indices']))//3 for m in j['meshes'] for p in m['primitives'])}
        if record['sex']=='female' and record['size']=='M':canonical=tris
    # A welded 3D position can have multiple UVs at a sewn panel boundary.
    # Record those actual correspondences for downstream panel-aware tools.
    seam_vertices=defaultdict(set)
    for triangle,positions in canonical:
        for uv,position in zip(triangle,positions):
            panel=next((name for name,(u,v,w,h) in LAYOUT.items() if u-1e-6<=uv[0]<=u+w+1e-6 and 1-v-h-1e-6<=uv[1]<=1-v+1e-6),None)
            if panel:seam_vertices[tuple(round(c,5) for c in position)].add((panel,tuple(round(c,6) for c in uv)))
    correspondences=[]
    for position,values in seam_vertices.items():
        entries=sorted(values)
        for i,a in enumerate(entries):
            for b in entries[i+1:]:
                if a[0]!=b[0] or abs(a[1][0]-b[1][0])>.20:
                    correspondences.append({'from':{'panel':a[0],'uv':a[1]},'to':{'panel':b[0],'uv':b[1]},'positionMeters':position})
    (directory/'seams.json').write_text(json.dumps({'version':VERSION,'sourceVariant':'female_M','method':'shared final GLB vertex positions with UV discontinuities; preview seam correspondences, not manufacturing seam allowance','correspondences':correspondences},indent=2))
    mask=Image.new('L',(2048,2048));draw=ImageDraw.Draw(mask);paths=[]
    for t,_ in canonical:
        draw.polygon([(round(p[0]*2048),round(p[1]*2048)) for p in t],fill=255)
        paths.append('M'+' L'.join(f'{p[0]*2048:.1f},{p[1]*2048:.1f}' for p in t)+'Z')
    rgba=Image.new('RGBA',(2048,2048),'white');rgba.putalpha(mask);rgba.save(directory/'mask.png')
    rgba.putalpha(mask.filter(ImageFilter.MaxFilter(9)));rgba.save(directory/'bleed-mask.png')
    blank=Image.new('RGBA',(2048,2048),'#ffffff');blank.save(directory/'blank.png')
    example=Image.new('RGB',(2048,2048),'#e8edef');ed=ImageDraw.Draw(example)
    colors=['#ed784f','#146e8a','#3a8f82','#a45987','#deb84f','#5884ab','#9a734f','#4d6b61']
    panels=[]
    guide=Image.new('RGB',(2048,2048),'#fafafa');gd=ImageDraw.Draw(guide);gd.bitmap((0,0),mask,fill='#cbd7de')
    for (name,(u,v,w,h)),color in zip(LAYOUT.items(),colors):
        if name not in style['printableRegions']:continue
        rect=[u,1-v-h,w,h];x,y,rw,rh=[a*2048 for a in rect];ed.rectangle([x,y,x+rw,y+rh],fill=color);ed.text((x+20,y+20),name+' UP',fill='white',font_size=35);gd.rectangle([x,y,x+rw,y+rh],outline='black',width=3);gd.text((x+10,y+10),name+' UP',fill='black',font_size=25)
        panels.append({'id':name,'rect':rect,'safeInsetPixels':8,'orientation':'upright outward; wearer left/right','seams':'panel boundaries; motif registration requires manual review'})
    guide.save(directory/'guide.png');example.save(directory/'example.png')
    (directory/'guide.svg').write_text('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2048 2048"><g fill="none" stroke="#526575" stroke-width="0.5">'+''.join('<path d="'+p+'"/>' for p in paths)+'</g>'+''.join(f'<text x="{p["rect"][0]*2048+12}" y="{p["rect"][1]*2048+30}" font-size="24">{p["id"]} UP</text>' for p in panels)+'</svg>')
    registry['templates'].append({'id':slug,'category':category,'dressStyle':style['id'],'version':VERSION,'resolution':2048,'printableMaterials':['Fabric_Atlas','Fabric_Trim'],'panels':panels,'mask':f'/assets/3d/studio/{slug}/mask.png','guidePng':f'/assets/3d/studio/{slug}/guide.png','guideSvg':f'/assets/3d/studio/{slug}/guide.svg','blank':f'/assets/3d/studio/{slug}/blank.png','example':f'/assets/3d/studio/{slug}/example.png','variants':variants})
    print(slug,len(variants),'fitted variants',flush=True)
(ROOT/'public/assets/3d/dresses/registry.json').write_text(json.dumps(registry,indent=2));print('EXPORTED',sum(len(t['variants']) for t in registry['templates']),'VARIANTS',len(registry['templates']),'TEMPLATES')
