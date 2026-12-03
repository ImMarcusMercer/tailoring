"""Record a review ONLY after the listed contact sheets were actually inspected.

This command deliberately accepts explicit variant identities; it does not scan
or approve a range automatically. Asset hashes invalidate reviews on rebuild.
"""
import argparse
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
ART=ROOT/'artifacts/garment-quality'
parser=argparse.ArgumentParser()
parser.add_argument('identities',nargs='+')
parser.add_argument('--note',default='Inspected all 45 views: panel joins, silhouette, neckline, shoulder/armhole, hems and surface artwork pass provisional preview review.')
args=parser.parse_args()
path=ART/'visual-reviews.json'
reviews=json.loads(path.read_text()) if path.exists() else {}
for identity in args.identities:
    record=json.loads((ART/'validation'/f'{identity}.json').read_text())
    if record.get('render_revision_pending'):raise RuntimeError(f'{identity}: render revision is pending')
    if not record['validation']['technical_pass']:raise RuntimeError(f'{identity}: technical failure')
    reviews[identity]={
        'asset_sha256':record['asset']['sha256'],
        'disposition':args.note,
        'conditions':['plain','checker','pattern','jersey-reference (color swatch only)','ai'],
        'views':9,
        'inspection_source':'384 px renders via 45-image contact sheet',
        'reviewer':'coding agent image inspection',
        'limitation':'Provisional fit requires shop approval; jersey swatch is not customer production artwork validation.'
    }
path.write_text(json.dumps(reviews,indent=2))
print('Recorded explicit inspections:',', '.join(args.identities))
