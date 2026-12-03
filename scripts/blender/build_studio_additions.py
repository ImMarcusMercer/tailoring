"""Sequential, resumable isolated Blender builds. No changes to existing assets."""
import subprocess, json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / 'artifacts/garment-additions'
ART.mkdir(parents=True, exist_ok=True)
for sex in ('male', 'female'):
    for size in ('M', 'XS', 'S', 'L', 'XL', 'XXL'):
        with (ART / f'build_{sex}_{size}.log').open('w', encoding='utf-8') as log:
            result = subprocess.run([r'C:\Program Files\Blender Foundation\Blender 4.2\blender.exe', '--background', '--threads', '6', '--python', str(ROOT / 'scripts/blender/studio_additions.py'), '--', sex, size], cwd=ROOT, stdout=log, stderr=subprocess.STDOUT, creationflags=subprocess.CREATE_NO_WINDOW)
        if result.returncode:
            raise RuntimeError(f'Build failed: {sex} {size}; see log')
        print('BUILT', sex, size, flush=True)
records = [json.loads(p.read_text()) for p in sorted((ART / 'validation').glob('*.json'))]
(ROOT / 'public/assets/3d/additions/manifest.json').write_text(json.dumps({'variants': records}, indent=2))
print('COMPLETE', len(records), flush=True)
