"""Sequential resumable Blender builds; one isolated process per variant."""
import argparse
import hashlib
import json
import subprocess
import struct
from pathlib import Path
from PIL import Image,ImageStat

ROOT=Path(__file__).resolve().parents[2]
ART=ROOT/'artifacts/garment-quality'
BLENDER=Path('C:/Program Files/Blender Foundation/Blender 4.2/blender.exe')
CATEGORIES=['Dress Shirt','Polo','T-Shirt','Jersey','Blazer','Pants','Dress']
SIZES=['M','XS','S','L','XL','XXL']
STATE=ART/'range-build-state.json'


def evidence_valid(identity):
    file=ART/'validation'/f'{identity}.json'
    if not file.exists():return False
    record=json.loads(file.read_text())
    if record.get('render_revision_pending'):return False
    if not record['validation']['technical_pass']:return False
    asset=ROOT/'public'/record['asset']['url'].lstrip('/')
    if not asset.exists() or hashlib.sha256(asset.read_bytes()).hexdigest()!=record['asset']['sha256']:return False
    images=list((ART/'renders'/identity).glob('*.jpg'))
    if len(images)!=45:return False
    for path in images:
        with Image.open(path) as source:
            image=source.convert('RGB');stat=ImageStat.Stat(image)
            if max(stat.stddev)<1 or max(e[1] for e in stat.extrema)<8:return False
    return True


def main():
    parser=argparse.ArgumentParser();parser.add_argument('--seed-male-m',action='store_true');parser.add_argument('--refinements',action='store_true');args=parser.parse_args()
    pending_path=ART/'pending-refinements.json'
    pending=json.loads(pending_path.read_text()) if pending_path.exists() else []
    state=json.loads(STATE.read_text()) if STATE.exists() else {'completed':[],'failed':[],'revision':'panel-range-final-20261202'}
    config_hash=hashlib.sha256()
    for path in ('scripts/blender/provisional-size-chart.json','lib/garment-atlas-layout.json','models/male-base-mesh-base_male.glb','models/female-base-mesh-base_female.glb'):
        config_hash.update((ROOT/path).read_bytes())
    fingerprint=config_hash.hexdigest()
    if state.get('configuration_fingerprint',fingerprint)!=fingerprint:
        if args.refinements:raise RuntimeError('Body, atlas or size chart changed; rebuild the full range first')
        state['completed']=[];state['failed']=[]
        print('CONFIGURATION_CHANGED_REBUILDING_RANGE',flush=True)
    state['configuration_fingerprint']=fingerprint
    if args.seed_male_m:
        for category in CATEGORIES:
            if category=='Pants':continue
            identity=category.lower().replace(' ','-')+'_male_M'
            if evidence_valid(identity) and identity not in state['completed']:state['completed'].append(identity)
    for sex in ('male','female'):
        for size in SIZES:
            for category in CATEGORIES:
                slug=category.lower().replace(' ','-');identity=f'{slug}_{sex}_{size}'
                if args.refinements and identity not in pending:continue
                if args.refinements and evidence_valid(identity):
                    record=json.loads((ART/'validation'/f'{identity}.json').read_text())
                    data=(ROOT/'public'/record['asset']['url'].lstrip('/')).read_bytes()
                    metadata=json.loads(data[20:20+struct.unpack_from('<I',data,12)[0]])
                    grade_current=record['grading']['step']>=0 or record['grading'].get('shoulder_direction_version')==2
                    style_current=(any(node.get('extras',{}).get('seat_ease_version')==2 for node in metadata.get('nodes',[])) if category=='Pants' else any(node.get('extras',{}).get('construction_version')==2 for node in metadata.get('nodes',[])) if category=='Blazer' else True)
                    if grade_current and style_current:
                        pending.remove(identity);pending_path.write_text(json.dumps(pending,indent=2))
                        print('KEPT_CURRENT_REFINEMENT',identity,flush=True);continue
                if not args.refinements and identity in state['completed'] and evidence_valid(identity):
                    print('KEPT_VALIDATED_EVIDENCE',identity,flush=True);continue
                print('BUILDING',identity,flush=True)
                logs=ART/'build-logs';logs.mkdir(exist_ok=True)
                with (logs/f'{identity}.log').open('w') as log:
                    result=subprocess.run([str(BLENDER),'--background','--threads','6','--python','scripts/blender/garment_release.py','--',sex,size,category],cwd=ROOT,stdout=log,stderr=subprocess.STDOUT,creationflags=subprocess.CREATE_NO_WINDOW)
                passed=result.returncode==0 and 'VARIANT_COMPLETE' in (logs/f'{identity}.log').read_text() and evidence_valid(identity)
                if passed:
                    if identity not in state['completed']:state['completed'].append(identity)
                    if identity in state['failed']:state['failed'].remove(identity)
                    if args.refinements and identity in pending:
                        pending.remove(identity);pending_path.write_text(json.dumps(pending,indent=2))
                elif identity not in state['failed']:state['failed'].append(identity)
                STATE.write_text(json.dumps(state,indent=2))
                print('BUILT' if passed else 'REJECTED',identity,'complete',len(state['completed']),'failed',len(state['failed']),flush=True)
    print('RANGE_FINISHED',len(state['completed']),len(state['failed']),flush=True)


if __name__=='__main__':main()
