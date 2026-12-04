"""Verify the shipped dress range and regenerate its reviewable coverage matrix."""
import csv,hashlib,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
records=json.loads((ROOT/'public/assets/3d/dresses/manifest.json').read_text())['variants']
templates=json.loads((ROOT/'public/assets/3d/dresses/registry.json').read_text())['templates']
styles=json.loads((ROOT/'public/assets/3d/dresses/styles.json').read_text())
lookup={t['dressStyle']:t for t in templates}
assert len(records)==78 and len(templates)==13 and len(styles)==13
assert len({(r['style'],r['sex'],r['size']) for r in records})==78
with (ROOT/'docs/dress-asset-coverage.csv').open('w',newline='',encoding='utf-8') as f:
    writer=csv.writer(f)
    writer.writerow(['style','sex','size','asset','sha256','bytes','triangles','inside_samples','minimum_clearance_mm','technical_pass','template','grading'])
    for record in records:
        template=lookup[record['style']];variant=template['variants']['female_'+record['size']];qa=record['validation']
        assert record['sex']=='female' and qa['technical_pass'] and qa['inside_samples']==0
        data=(ROOT/'public'/record['asset']['url'].lstrip('/')).read_bytes()
        assert hashlib.sha256(data).hexdigest()==record['asset']['sha256']==variant['sha256']
        assert variant['triangles']<40000 and len(data)<1500000
        for kind in ('mask','outline','bleed-mask'):
            assert (ROOT/f'public/assets/3d/studio/{template["id"]}/boundaries/female_{record["size"]}-{kind}.png').exists()
        writer.writerow([record['style'],record['sex'],record['size'],record['asset']['url'],record['asset']['sha256'],len(data),variant['triangles'],qa['inside_samples'],round(qa['min_clearance_m']*1000,3),qa['technical_pass'],template['id'],'provisional-default'])
summary={'styles':13,'assets':78,'totalBytes':sum(r['asset']['bytes'] for r in records),'maxTriangles':max(v['triangles'] for t in templates for v in t['variants'].values()),'maxAssetBytes':max(r['asset']['bytes'] for r in records),'minimumParentClearanceMm':min(r['validation']['min_clearance_m']*1000 for r in records),'insideSamples':sum(r['validation']['inside_samples'] for r in records),'allTechnicalPass':all(r['validation']['technical_pass'] for r in records)}
output=ROOT/'artifacts/dresses';output.mkdir(parents=True,exist_ok=True)
(output/'coverage-summary.json').write_text(json.dumps(summary,indent=2)+'\n')
print(json.dumps(summary,indent=2))
