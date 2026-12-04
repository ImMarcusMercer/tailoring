"""Generate editor-only boundaries from each shipped garment's exact UV0 triangles.
Does not alter garment assets, production atlases or template versions.
"""
import json
import struct
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageChops, ImageOps

ROOT = Path(__file__).resolve().parents[1]
registry = json.loads((ROOT / ('public/assets/3d/dresses/registry.json' if '--dresses' in sys.argv else 'public/assets/3d/studio/registry.json')).read_text())

def accessor_reader(path):
    data = path.read_bytes()
    length = struct.unpack_from('<I', data, 12)[0]
    model = json.loads(data[20:20 + length])
    offset = 28 + length
    def read(index):
        a = model['accessors'][index]
        view = model['bufferViews'][a['bufferView']]
        width = {'SCALAR': 1, 'VEC2': 2}[a['type']]
        fmt = {5126: 'f', 5125: 'I', 5123: 'H', 5121: 'B'}[a['componentType']]
        stride = view.get('byteStride', struct.calcsize(fmt) * width)
        start = offset + view.get('byteOffset', 0) + a.get('byteOffset', 0)
        return [struct.unpack_from('<' + fmt * width, data, start + k * stride) for k in range(a['count'])]
    return model, read

count = 0
for template in registry['templates']:
    directory = ROOT / 'public/assets/3d/studio' / template['id'] / 'boundaries'
    directory.mkdir(parents=True, exist_ok=True)
    for fit, variant in template['variants'].items():
        if '--outline-only' in sys.argv:
            mask=Image.open(directory / f'{fit}-mask.png').getchannel('A')
        else:
            model, read = accessor_reader(ROOT / 'public' / variant['asset'].lstrip('/'))
            mask = Image.new('L', (1024, 1024))
            draw = ImageDraw.Draw(mask)
            for mesh in model['meshes']:
                for primitive in mesh['primitives']:
                    material = model['materials'][primitive['material']].get('name', '')
                    if not material.startswith('Fabric_'):
                        continue
                    uv = read(primitive['attributes']['TEXCOORD_0'])
                    indices = [i[0] for i in read(primitive['indices'])]
                    for k in range(0, len(indices), 3):
                        points = [uv[i] for i in indices[k:k+3]]
                        area = abs((points[1][0]-points[0][0])*(points[2][1]-points[0][1])-(points[2][0]-points[0][0])*(points[1][1]-points[0][1]))
                        if area > 1e-10:
                            draw.polygon([(round(x*1024), round(y*1024)) for x, y in points], fill=255)
        rgba = Image.new('RGBA', mask.size, 'white')
        rgba.putalpha(mask)
        rgba.save(directory / f'{fit}-mask.png', optimize=True)
        outline = Image.new('RGBA', mask.size)
        # Treat each panel independently so neighboring UV islands cannot hide
        # a side seam or hem where two allocation rectangles touch.
        for panel in template['panels']:
            x,y,w,h=panel['rect']
            box=tuple(round(v*1024) for v in (x,y,x+w,y+h))
            piece=ImageOps.expand(mask.crop(box),border=4,fill=0)
            outer=ImageChops.subtract(piece.filter(ImageFilter.MaxFilter(7)),piece.filter(ImageFilter.MinFilter(7)))
            inner=ImageChops.subtract(piece.filter(ImageFilter.MaxFilter(3)),piece.filter(ImageFilter.MinFilter(3)))
            edge=Image.new('RGBA',piece.size,'white');edge.putalpha(outer)
            ink=Image.new('RGBA',piece.size,'#165b50');ink.putalpha(inner)
            edge=Image.alpha_composite(edge,ink).crop((4,4,piece.width-4,piece.height-4))
            outline.alpha_composite(edge,(box[0],box[1]))
        outline.save(directory / f'{fit}-outline.png', optimize=True)
        count += 1
    print(template['category'], str(len(template['variants']))+' fit boundaries', flush=True)
print('Generated', count, 'fit masks and outlines')
