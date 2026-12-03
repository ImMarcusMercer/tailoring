"""Refresh selected completed render contact sheets during an incremental build."""
import argparse
import json
import runpy
from pathlib import Path
from PIL import Image,ImageDraw

q=runpy.run_path(str(Path(__file__).with_name('quality_report.py')))
ART=q['ART']
parser=argparse.ArgumentParser();parser.add_argument('identities',nargs='+');args=parser.parse_args()
for identity in args.identities:
    record=json.loads((ART/'validation'/f'{identity}.json').read_text())
    if record.get('render_revision_pending'):raise RuntimeError(f'{identity}: renders still pending')
    contact=Image.new('RGB',(1440,900),'#28313a');draw=ImageDraw.Draw(contact)
    for row,condition in enumerate(q['CONDITIONS']):
        for col,view in enumerate(q['VIEWS']):
            path=ART/'renders'/identity/f'{condition}_{view}.jpg'
            with Image.open(path) as source:
                if min(source.size)<384:raise RuntimeError(f'{identity}: inspection resolution too low')
                contact.paste(source.convert('RGB').resize((160,160)),(col*160,row*180))
            draw.text((col*160+3,row*180+162),f'{condition} {view}',fill='white')
    contact.save(ART/'contacts'/f'{identity}.jpg',quality=90)
    print(identity)
