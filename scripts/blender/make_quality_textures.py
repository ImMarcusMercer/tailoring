"""Deterministic UV fixtures and editor-compatible atlases (no credentials)."""
from pathlib import Path
import json
from PIL import Image,ImageDraw,ImageFont
import math

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'artifacts/garment-quality/fixtures';OUT.mkdir(parents=True,exist_ok=True)
LAYOUT=json.loads((ROOT/'lib/garment-atlas-layout.json').read_text())
N=2048
font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',38)
checker=Image.new('RGB',(N,N),'#d4d9de');draw=ImageDraw.Draw(checker)
for name,(u,v,w,h) in LAYOUT.items():
 x0,y0=int(u*N),int((1-v-h)*N);width,height=int(w*N),int(h*N)
 for y in range(0,height,48):
  for x in range(0,width,48):
   fill='#f7f6ed' if (x//48+y//48)%2==0 else '#203a56'
   draw.rectangle((x0+x,y0+y,min(x0+x+47,x0+width-1),min(y0+y+47,y0+height-1)),fill=fill)
 draw.rectangle((x0,y0,x0+width-1,y0+height-1),outline='#ed623a',width=5)
 draw.text((x0+14,y0+8),name.upper()+' UP',font=font,fill='#e73434',stroke_width=1)
checker.save(OUT/'atlas-checker.png')

pattern=Image.new('RGB',(N,N),'#f5f0dc');draw=ImageDraw.Draw(pattern)
for x in range(-N,N*2,90):draw.polygon([(x,0),(x+26,0),(x+N+26,N),(x+N,N)],fill='#1f686c')
for y in range(0,N,190):
 draw.line((0,y,N,y),fill='#cf5940',width=10)
 for x in range(40,N,190):draw.ellipse((x,y+30,x+32,y+62),fill='#20344c')
pattern.save(OUT/'pattern-source.png')

def atlas(source_path,name):
 source=Image.open(source_path).convert('RGB')
 out=Image.new('RGB',(N,N),'#ece7df')
 for panel,(u,v,w,h) in LAYOUT.items():
  width,height=int(w*N),int(h*N)
  # Texture source is sampled at a common texel scale, not stretched into strips.
  tile=source.resize((512,512),Image.Resampling.LANCZOS)
  patch=Image.new('RGB',(width,height))
  for x in range(0,width,512):
   for y in range(0,height,512):patch.paste(tile,(x,y))
  out.paste(patch,(int(u*N),int((1-v-h)*N)))
 out.save(OUT/name)

atlas(OUT/'pattern-source.png','atlas-pattern.png')
if (OUT/'ai-textile-source.png').exists():atlas(OUT/'ai-textile-source.png','atlas-ai.png')

# The only repository jersey image is a shaded preview, not production artwork.
# Keep its compatibility result explicit rather than silently treating it as albedo.
jersey=ROOT/'public/assets/3d/renders/jersey_male_M_front.png'
if jersey.exists():
 Image.open(jersey).save(OUT/'jersey-reference.png')
 reference=Image.open(jersey).convert('RGB');cloth=reference.crop((220,370,470,440))
 atlas_path=OUT/'jersey-color-extract.png';cloth.resize((512,512),Image.Resampling.LANCZOS).save(atlas_path)
 atlas(atlas_path,'atlas-jersey-reference.png')
(OUT/'atlas-layout.json').write_text(json.dumps({'version':'retail-panels-v2','uv_origin':'bottom-left','regions':LAYOUT,'jersey_reference_status':'reference-only image; cropped solid-fabric sample, not recovered customer artwork','ai_tool':'built-in image_gen','ai_prompt':'Flat seamless botanical fabric print; navy/teal sprigs, coral diagonal stripes on ivory, no garment, person, text or watermark.'},indent=2))
print('QUALITY_TEXTURES_READY',OUT)

# Reusable tangent-space cotton weave, independent of every customer image.
normal_dir=ROOT/'public/assets/3d/v2/textures';normal_dir.mkdir(parents=True,exist_ok=True)
normal=Image.new('RGB',(256,256));pixels=normal.load()
for y in range(256):
 for x in range(256):
  dx=.16*math.sin(x*math.tau/8)*(.6+.4*math.cos(y*math.tau/16))
  dy=.16*math.sin(y*math.tau/8)*(.6+.4*math.cos(x*math.tau/16))
  nz=1/math.sqrt(1+dx*dx+dy*dy)
  pixels[x,y]=(round((dx*nz*.5+.5)*255),round((dy*nz*.5+.5)*255),round((nz*.5+.5)*255))
normal.save(normal_dir/'cotton-normal.png')
