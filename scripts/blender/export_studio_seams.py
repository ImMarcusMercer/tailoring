"""Refresh exact seam metadata without changing any garment or template image."""
import json
import struct
from pathlib import Path

source=Path(__file__).with_name('export_studio_templates.py')
def read_glb(path):
    data=path.read_bytes();length=struct.unpack_from('<I',data,12)[0];metadata=json.loads(data[20:20+length]);binary=28+length
    def accessor(index):
        item=metadata['accessors'][index];view=metadata['bufferViews'][item['bufferView']]
        width={'SCALAR':1,'VEC2':2,'VEC3':3}[item['type']];fmt={5126:'f',5125:'I',5123:'H'}[item['componentType']]
        stride=view.get('byteStride',struct.calcsize(fmt)*width);offset=binary+view.get('byteOffset',0)+item.get('byteOffset',0)
        return [struct.unpack_from('<'+fmt*width,data,offset+row*stride) for row in range(item['count'])]
    return metadata,accessor
from collections import defaultdict
ROOT=source.parents[2]
layout=json.loads((ROOT/'lib/garment-atlas-layout.json').read_text())
registry=json.loads((ROOT/'public/assets/3d/studio/registry.json').read_text())
for template in registry['templates']:
    j,accessor=read_glb(ROOT/'public'/template['variants']['male_M']['asset'].lstrip('/'))
    vertices=defaultdict(set)
    for mesh in j['meshes']:
        for primitive in mesh['primitives']:
            if not j['materials'][primitive['material']].get('name','').startswith('Fabric_'):continue
            positions=accessor(primitive['attributes']['POSITION']);uvs=accessor(primitive['attributes']['TEXCOORD_0'])
            for position,uv in zip(positions,uvs):
                panel=next((name for name,(u,v,w,h) in layout.items() if u-1e-6<=uv[0]<=u+w+1e-6 and 1-v-h-1e-6<=uv[1]<=1-v+1e-6),None)
                if panel:vertices[tuple(round(x,5) for x in position)].add((panel,tuple(round(x,6) for x in uv)))
    pairs=[]
    for position,values in vertices.items():
        values=sorted(values)
        for i,a in enumerate(values):
            for b in values[i+1:]:
                if a[0]!=b[0] or abs(a[1][0]-b[1][0])>.20:pairs.append({'from':{'panel':a[0],'uv':a[1]},'to':{'panel':b[0],'uv':b[1]},'positionMeters':position})
    directory=ROOT/'public/assets/3d/studio'/template['id']
    (directory/'seams.json').write_text(json.dumps({'version':registry['version'],'sourceVariant':'male_M','method':'shared final GLB vertex positions with UV discontinuities; preview seam correspondences, not manufacturing seam allowance','correspondences':pairs},indent=2))
    print(template['id'],len(pairs),'UV seam correspondences')
