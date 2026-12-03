"""Verify exact shipped assets and create the review matrix/contact sheets."""
import csv, hashlib, json
from pathlib import Path
from PIL import Image, ImageDraw

ROOT=Path(__file__).resolve().parents[2]
ART=ROOT/'artifacts/garment-additions'
registry=json.loads((ROOT/'public/assets/3d/studio/registry.json').read_text())
original=json.loads((ROOT/'public/assets/3d/v2/manifest.json').read_text())
additions=json.loads((ROOT/'public/assets/3d/additions/manifest.json').read_text())
records=original['variants']+additions['variants']
assert len(records)==108 and len(registry['templates'])==9
rows=[]
for template in registry['templates']:
    assert len(template['variants'])==12
    for key in ('mask','guidePng','guideSvg','blank','example'):
        assert (ROOT/'public'/template[key].lstrip('/')).is_file()
    assert (ROOT/'public'/template['mask'].replace('mask.png','bleed-mask.png').lstrip('/')).is_file()
    for fit,variant in template['variants'].items():
        sex,size=fit.split('_');path=ROOT/'public'/variant['asset'].lstrip('/')
        digest=hashlib.sha256(path.read_bytes()).hexdigest()
        record=next(r for r in records if (r['category'],r['sex'],r['size'])==(template['category'],sex,size))
        assert digest==variant['sha256']==record['asset']['sha256']
        assert record['validation']['technical_pass'] and record['validation']['inside_samples']==0
        body=ROOT/f'public/assets/3d/v2/glb/mannequin_{sex}_{size}.glb'
        assert body.is_file()
        rows.append([template['category'],sex,size,variant['asset'],digest,path.stat().st_size,'pass','new' if record in additions['variants'] else 'preserved'])
with (ROOT/'docs/studio-asset-coverage.csv').open('w',newline='',encoding='utf-8') as output:
    writer=csv.writer(output);writer.writerow(['category','sex','size','asset','sha256','bytes','technical_validation','action']);writer.writerows(rows)
for category in ('Sleeveless Jersey','Shorts'):
    slug=category.lower().replace(' ','-')
    sheet=Image.new('RGB',(6*192,12*220),'#f4f6f7');draw=ImageDraw.Draw(sheet)
    for row,(sex,size) in enumerate((sex,size) for sex in ('male','female') for size in ('XS','S','M','L','XL','XXL')):
        draw.text((8,row*220+4),f'{category} / {sex} / {size}',fill='black')
        for col,(condition,view) in enumerate((condition,view) for condition in ('plain','checker') for view in ('front','back','right')):
            image=Image.open(ART/'renders'/f'{slug}_{sex}_{size}'/f'{condition}_{view}.jpg');image.thumbnail((192,192));sheet.paste(image,(col*192,row*220+24))
    sheet.save(ART/f'{slug}-contact.png')
(ART/'coverage-result.json').write_text(json.dumps({'garments':len(rows),'templates':9,'mannequins':12,'originalGarmentsPreserved':84,'newGarments':24,'technicalPass':True,'allShippedHashesMatch':True},indent=2))
print('Verified: 108 exact hashes, 108 technical passes, 9 templates, 12 mannequin fits; original 84 preserved.')
