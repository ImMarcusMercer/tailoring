"""Build additive sleeveless/shorts assets without rewriting historical v2 files.

Run in background Blender: --python scripts/blender/studio_additions.py -- male M
Uses the same graded bodies, sewn panel solver and UV contract as the retail range.
"""
import runpy, sys, json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
q = runpy.run_path(str(ROOT / 'scripts/blender/garment_release.py'))
globals().update({k: v for k, v in q.items() if not k.startswith('__')})
OUT = ROOT / 'public/assets/3d/additions'
ART = ROOT / 'artifacts/garment-additions'
for directory in (OUT / 'glb', ART / 'sources', ART / 'validation'):
    directory.mkdir(parents=True, exist_ok=True)

sex, size = sys.argv[sys.argv.index('--') + 1:][:2]
for category in ('Sleeveless Jersey', 'Shorts'):
    slug = category.lower().replace(' ', '-')
    proof = ART / 'validation' / f'{slug}_{sex}_{size}.json'
    if proof.exists():
        previous = json.loads(proof.read_text())
        target = ROOT / 'public' / previous['asset']['url'].lstrip('/')
        if target.exists() and hashlib.sha256(target.read_bytes()).hexdigest() == previous['asset']['sha256'] and previous['validation']['technical_pass'] and (previous.get('uvRevision') == 3 if category == 'Sleeveless Jersey' else previous.get('constructionRevision') == 2):
            print('REUSING', slug, sex, size, flush=True)
            continue
    clear_scene()
    body, bones = import_body(sex)
    chart = grade_body(body, bones, sex, size)
    garment, measurements = build_pants(body, bones, sex, size, shorts=True) if category == 'Shorts' else build_oxford(body, bones, sex, size, category=category)
    garment['category'] = category
    validation = inspect_mesh(garment, body)
    if not validation['technical_pass']:
        raise RuntimeError(json.dumps(validation))
    studio()
    bpy.ops.wm.save_as_mainfile(filepath=str(ART / 'sources' / f'{slug}_{sex}_{size}.blend'), compress=True)
    asset = export_objects([garment] + list(garment.children_recursive), OUT / 'glb' / f'garment_{slug}_{sex}_{size}.glb')
    for condition in ('plain', 'checker'):
        set_texture(condition)
        render_views(garment, bones, ART / 'renders' / f'{slug}_{sex}_{size}', condition, resolution=384, jpeg=True)
    proof.write_text(json.dumps({'category': category, 'sex': sex, 'size': size, 'asset': asset, 'grading': chart, 'validation': validation, 'constructionRevision': 2, 'uvRevision': 3}, indent=2))
    print('ADDITION_COMPLETE', category, sex, size, flush=True)
