"""Build the local evidence index and versioned asset manifest.

This checks coverage and image validity. It never marks human visual acceptance
from a successful export, render, build or collision check.
"""
import json
import hashlib
import html
from pathlib import Path
from PIL import Image,ImageDraw,ImageStat

ROOT=Path(__file__).resolve().parents[2]
ART=ROOT/'artifacts/garment-quality'
OUT=ROOT/'public/assets/3d/v2'
SIZES=['XS','S','M','L','XL','XXL']
CATS=['dress-shirt','polo','t-shirt','jersey','blazer','pants','dress']
VIEWS=['front','back','left','right','front-three-quarter','back-three-quarter','collar','shoulder-armpit','cuffs-hem']
CONDITIONS=['plain','checker','pattern','jersey-reference','ai']


def main():
    records=[]
    reviews_path=ART/'visual-reviews.json'
    reviews=json.loads(reviews_path.read_text()) if reviews_path.exists() else {}
    for path in (ART/'validation').glob('*.json'):
        record=json.loads(path.read_text())
        slug=record['category'].lower().replace(' ','-')
        identity=f"{slug}_{record['sex']}_{record['size']}"
        review=reviews.get(identity)
        if isinstance(review,dict) and review.get('asset_sha256')==record['asset']['sha256'] and not record.get('render_revision_pending'):
            record['visual_status']=review['disposition'];record['visual_review']=review
        directory=ART/'renders'/identity
        evidence=[];missing=[];blank=[];resolutions=[]
        contact=Image.new('RGB',(9*160,5*180),'#28313a');draw=ImageDraw.Draw(contact)
        for row,condition in enumerate(CONDITIONS):
            for col,view in enumerate(VIEWS):
                path=directory/f'{condition}_{view}.jpg'
                if not path.exists():missing.append(path.name);continue
                with Image.open(path) as source:
                    resolutions.append(min(source.size))
                    image=source.convert('RGB')
                    stat=ImageStat.Stat(image)
                    if max(stat.extrema[channel][1] for channel in range(3))<8 or max(stat.stddev)<1:blank.append(path.name)
                    contact.paste(image.resize((160,160)),(col*160,row*180))
                draw.text((col*160+3,row*180+162),f'{condition} {view}',fill='white')
                evidence.append(str(path.relative_to(ART)).replace('\\','/'))
        contacts=ART/'contacts';contacts.mkdir(exist_ok=True)
        contact.save(contacts/f'{identity}.jpg',quality=90)
        record['render_validation']={'expected':45,'present':len(evidence),'missing':missing,'blank':blank,'minimum_resolution':min(resolutions,default=0),'closeups':'nine specified views; pants uses waistband/rise/leg hems for inapplicable shirt features'}
        record['ai_status']='built-in generated textile; editor/catalog/order and native WebP preparation verified; live Cloudflare unconfigured'
        record['evidence']=evidence
        record['contact_sheet']=f'contacts/{identity}.jpg'
        record['before_evidence']=[str(path.relative_to(ART)).replace('\\','/') for path in (ART/'before-replay'/identity).glob('*.jpg')]
        before_valid=len(record['before_evidence'])==3
        for relative in record['before_evidence']:
            with Image.open(ART/relative) as source:
                before_valid=before_valid and min(source.size)>=256 and max(ImageStat.Stat(source.convert('RGB')).stddev)>1
        record['before_render_validation']={'method':'archived preview replay, not historical browser capture','three_nonblank_views':before_valid}
        asset=ROOT/'public'/record['asset']['url'].lstrip('/')
        record['asset']['current_hash_matches']=asset.exists() and hashlib.sha256(asset.read_bytes()).hexdigest()==record['asset']['sha256']
        records.append(record)
    records.sort(key=lambda r:(r['category'],r['sex'],SIZES.index(r['size'])))
    manifest={'version':'retail-panels-v2','status':'provisional-size-chart; visual acceptance tracked separately','units':'meters','up':'Y','front':'+Z','uv_origin':'glTF top-left; authoring atlas bottom-left','atlas':json.loads((ROOT/'lib/garment-atlas-layout.json').read_text()),'chart':json.loads((ROOT/'scripts/blender/provisional-size-chart.json').read_text()),'legacy':{'status':'retained for historical references','garments':'/assets/3d/glb/','source_bodies':'/assets/3d/models/'},'expected_variants':84,'variants':records}
    (OUT/'manifest.json').write_text(json.dumps(manifest,indent=2))
    coverage={'expected_variants':84,'generated_records':len(records),'technical_passes':sum(r['validation']['technical_pass'] for r in records),'complete_render_sets':sum(r['render_validation']['present']==45 and not r['render_validation']['blank'] and r['render_validation']['minimum_resolution']>=384 and not r.get('render_revision_pending') for r in records),'visually_reviewed':sum(r['visual_status']!='awaiting-inspection' for r in records),'all_hashes_match':all(r['asset']['current_hash_matches'] for r in records),'source_blends':len(list((ART/'sources').glob('*.blend'))),'visual_acceptance':'recorded separately; provisional sizing and reference-only jersey limitations apply'}
    coverage['complete_before_sets']=sum(r['before_render_validation']['three_nonblank_views'] for r in records)
    coverage['inspection_images']=sum(r['render_validation']['present'] for r in records)
    (ART/'coverage.json').write_text(json.dumps(coverage,indent=2))
    rows=[]
    for record in records:
        identity=record['category']+' '+record['sex']+' '+record['size']
        status='technical pass' if record['validation']['technical_pass'] else 'REJECTED: technical defect'
        count=record['render_validation']['present']
        before=''.join(f'<a href="{path}"><img style="max-width:256px" loading="lazy" src="{path}" alt="Archived preview replay"></a>' for path in record['before_evidence'])
        rows.append(f'<article><h2>{html.escape(identity)} — {status}; {count}/45 views</h2><p>Visual review: {html.escape(record["visual_status"])}. Jersey swatch is reference-only; AI source uses the built-in image tool.</p><details><summary>Before: archived preview replay</summary><p>Reproduced from the preserved fitting code and original M assets with the former size factor. Original Oxford UI screenshots are in before/.</p>{before}</details><a href="{record["contact_sheet"]}"><img loading="lazy" src="{record["contact_sheet"]}" alt="{html.escape(identity)} five-condition nine-view contact sheet"></a><details><summary>Individual renders and measurements</summary><pre>{html.escape(json.dumps(record,indent=2))}</pre></details></article>')
    (ART/'index.html').write_text('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Garment quality evidence</title><style>body{background:#18212a;color:#eee;font:15px system-ui;max-width:1500px;margin:30px auto;padding:15px}img{width:100%;height:auto}article{margin:40px 0}a{color:#9ed8dd}pre{white-space:pre-wrap;font-size:12px}</style><h1>Garment quality evidence</h1><p>Provisional sizing. Historical models remain intact. These are actual Blender renders, without image retouching. Shaded jersey previews are incompatible with flat full-coverage production artwork; the crop is a fabric-color reference only. Cloudflare generation itself remains unconfigured.</p><pre>'+html.escape(json.dumps(coverage,indent=2))+'</pre>'+''.join(rows)+'</html>')
    # Six sizes together for shape and cross-size UV review, one sheet per
    # category/sex/condition. Keep the individual 45-image sheets as evidence.
    grouped=ART/'range-contacts';grouped.mkdir(exist_ok=True)
    for category in CATS:
        for sex in ('male','female'):
            for condition in CONDITIONS:
                sheet=Image.new('RGB',(9*160,6*180),'#28313a');draw=ImageDraw.Draw(sheet)
                for row,size in enumerate(SIZES):
                    for col,view in enumerate(VIEWS):
                        path=ART/'renders'/f'{category}_{sex}_{size}'/f'{condition}_{view}.jpg'
                        if path.exists():
                            with Image.open(path) as image:sheet.paste(image.convert('RGB').resize((160,160)),(col*160,row*180))
                        draw.text((col*160+3,row*180+162),f'{size} {view}',fill='white')
                sheet.save(grouped/f'{category}_{sex}_{condition}.jpg',quality=90)
    print(json.dumps(coverage,indent=2))


if __name__=='__main__':main()
