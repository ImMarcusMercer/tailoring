"""Resumable isolated dress builds; never rewrites historical garment assets."""
import json,subprocess,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
ART=ROOT/'artifacts/dresses';ART.mkdir(parents=True,exist_ok=True)
for size in (sys.argv[1:] or ['XS','S','L','XL','XXL']):
    with (ART/f'build_{size}.log').open('w',encoding='utf-8') as log:
        result=subprocess.run([r'C:\Program Files\Blender Foundation\Blender 4.2\blender.exe','--background','--threads','6','--python',str(ROOT/'scripts/blender/dress_collection.py'),'--',size,'all'],cwd=ROOT,stdout=log,stderr=subprocess.STDOUT,creationflags=subprocess.CREATE_NO_WINDOW)
    if result.returncode:raise RuntimeError(f'Dress build failed for {size}; see build log')
    print('BUILT',size,flush=True)
records=[json.loads(p.read_text()) for p in sorted((ART/'validation').glob('*.json'))]
(ROOT/'public/assets/3d/dresses/manifest.json').write_text(json.dumps({'variants':records},indent=2)+'\n')
print('COMPLETE',len(records),'dress assets',flush=True)
