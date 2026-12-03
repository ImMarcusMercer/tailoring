"""Build the local evidence index; does not modify application data or assets."""
from pathlib import Path
import csv
import hashlib
import html
import json

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'artifacts/design-studio'

verification = []
for matrix in ('asset-coverage.csv', 'mannequin-coverage.csv'):
    with (OUT / matrix).open(encoding='utf-8') as f:
        variants = list(csv.DictReader(f))
    for variant in variants:
        relative = variant['asset'].replace('\\', '/').lstrip('/')
        asset = ROOT / ('public/' + relative if relative.startswith('assets/') else relative)
        if not asset.is_file() or hashlib.sha256(asset.read_bytes()).hexdigest() != variant['sha256']:
            raise RuntimeError(f'Missing or modified coverage asset: {asset}')
    verification.append({'matrix': matrix, 'rows': len(variants), 'all_files_present': True, 'all_sha256_match': True})
(OUT / 'coverage-verification.json').write_text(json.dumps(verification, indent=2) + '\n', encoding='utf-8')

features = [
    ('Reusable garment/body library', 'pass', '84 garments + 12 bodies; prior technical and visual reviews retained', 'asset-coverage.csv'),
    ('Canonical templates and fit maps', 'pass', '7 actual UV guides, masks, seam maps; 84 pinned variant hashes', '../../public/assets/3d/studio/registry.json'),
    ('Mode A external template round trip', 'pass', 'Downloaded guide; external asymmetric PNG uploaded, inspected and submitted without new GLBs', 'template-roundtrip-tests.log'),
    ('Mode A browser design/export', 'pass', 'Layers, clean PNG, draft reopening and versioned package on common compositor', 'screenshots/mode-A-workspace.png'),
    ('Mode B panel correction', 'pass', 'Combined split, crop/mask, explicit missing panels, four-corner warp and manual fallback', 'screenshots/mode-B-workspace.png'),
    ('Mode C fabric and solid', 'pass', 'Physical repeat, rotation/offsets, panel selection and compatible variant switches', 'screenshots/mode-C-workspace.png'),
    ('Circle, square and rectangle crop', 'pass', 'Actual PNG alpha inspected; non-destructive re-edit and undo/redo', 'screenshots/mode-C-circle-cropper.png'),
    ('Background removal/manual masks', 'pass', 'Local edge-connected color removal, erase/restore; enclosed white detail test', 'screenshots/mask-restore.png'),
    ('Shared 2D/3D logo placement', 'pass', 'UV raycast, keyboard/numeric alternatives, layer ordering, explicit mirroring and panel clipping', 'screenshots/direct-3d-placement.png'),
    ('Text and physical sizing', 'pass', 'Bundled licensed font; saved 8 cm width retained across sizes; dimensions provisional', 'acceptance-browser-tests.log'),
    ('Draft save/reopen/export', 'pass', 'IndexedDB demo/recovery plus authenticated revision RPC and package validation', 'acceptance-browser-tests.log'),
    ('Administrator approval/publication', 'pass', 'Local demo end-to-end plus PostgreSQL MFA/ownership checks; 12 fitted atlas outputs', 'screenshots/published-catalog.png'),
    ('Catalog/order integration', 'pass', 'Published fitted atlases and immutable saved order revision exercised', 'screenshots/pinned-order-revision.png'),
    ('Existing business regression', 'pass', 'Existing browser scenarios and unit/security/database tests retained', 'acceptance-browser-tests.log'),
    ('Upload and cross-account isolation', 'pass', 'Signature/pixel/byte limits, unsafe SVG rejection, RLS and MFA fail-closed tests', 'unit-tests.log'),
    ('WebGL failure/mobile viewport', 'pass', '2D export without WebGL; 390 px responsive software-rendered viewport', 'performance/390.json'),
    ('Commercial mannequin provenance', 'blocked', 'Supplied body redistribution license is not documented; do not treat as commercially cleared', '../../ASSET_LICENSES.md'),
    ('Shop-approved manufacturing fit', 'blocked', 'User authorized provisional chart; shop-approved measurements still needed', '../../scripts/blender/provisional-size-chart.json'),
    ('Hosted Auth/Storage acceptance', 'blocked', 'No hosted migration applied; real multi-account sessions and signed URLs await deployment setup', '../../docs/DESIGN_STUDIO_IMPLEMENTATION.md'),
    ('Live AI provider', 'blocked', 'Existing Cloudflare provider unconfigured locally; manual workflow and failure path tested', '../../docs/DESIGN_STUDIO_IMPLEMENTATION.md'),
    ('Physical mobile GPU/low memory', 'blocked', 'Viewport/SwiftShader measurements do not establish physical-device performance', 'mesh-budgets.json'),
    ('Shaded jersey production-art recovery', 'blocked', 'Existing image cannot supply unseen or undistorted flat artwork; manual review required', '../../docs/DESIGN_STUDIO_IMPLEMENTATION.md'),
]
with (OUT / 'feature-coverage.csv').open('w', newline='', encoding='utf-8') as f:
    writer = csv.writer(f)
    writer.writerow(['feature', 'status', 'scope_or_limitation', 'evidence'])
    writer.writerows(features)

images = sorted((OUT / 'screenshots').glob('*.png'))
images += sorted((OUT / 'template-roundtrip').glob('*.png'))
cards = ''.join(
    f'<figure><a href="{html.escape(p.relative_to(OUT).as_posix())}"><img loading="lazy" src="{html.escape(p.relative_to(OUT).as_posix())}" alt="{html.escape(p.stem)}"></a><figcaption>{html.escape(p.stem)}</figcaption></figure>'
    for p in images
)
rows = ''.join(f'<tr><td>{html.escape(name)}</td><td>{status}</td><td>{html.escape(scope)}</td><td><a href="{html.escape(url)}">Evidence</a></td></tr>' for name, status, scope, url in features)
(OUT / 'index.html').write_text('''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Salapang Design Studio evidence</title><style>body{font:16px/1.5 system-ui;margin:32px;background:#eef2f4;color:#17232a}a{color:#086459}table{border-collapse:collapse;width:100%;background:white}td,th{padding:10px;border:1px solid #ccd4d8;text-align:left}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px}figure{margin:0;background:white;padding:12px}img{width:100%;height:350px;object-fit:contain}h1,h2{line-height:1.2}</style><h1>Salapang Design Studio: local implementation evidence</h1><p>Actual browser captures and exported pixels. These records do not establish hosted deployment, production fit, commercial model rights or physical-device performance.</p><p><a href="../../docs/DESIGN_STUDIO_IMPLEMENTATION.md">Implementation report</a> · <a href="asset-coverage.csv">84 garment variants</a> · <a href="mannequin-coverage.csv">12 body variants</a> · <a href="feature-coverage.csv">Feature matrix</a> · <a href="../garment-quality/index.html">Geometry before/after and 3,780 renders</a></p><h2>Acceptance coverage</h2><table><thead><tr><th>Feature</th><th>Status</th><th>Verified scope / limitation</th><th>Evidence</th></tr></thead><tbody>''' + rows + '</tbody></table><h2>Browser screenshots and real exported images</h2><section>' + cards + '</section></html>', encoding='utf-8')

files = (OUT / 'implementation-files.txt').read_text(encoding='utf-8').splitlines()
files += ['scripts/blender/export_studio_seams.py', 'scripts/build_studio_evidence.py', 'tests/studio-templates.spec.ts', 'public/assets/3d/studio/', 'public/fonts/NotoSans.ttf', 'public/fonts/OFL-NotoSans.txt']
(OUT / 'implementation-files.txt').write_text('\n'.join(dict.fromkeys(files)) + '\n', encoding='utf-8')

performance = {str(width): json.loads((OUT / f'performance/{width}.json').read_text(encoding='utf-8')) for width in (390, 1440)}
(OUT / 'evidence-summary.json').write_text(json.dumps({'features': len(features), 'garment_variants': 84, 'body_variants': 12, 'screenshots_and_exports': len(images), 'performance': performance}, indent=2) + '\n', encoding='utf-8')
print(f'Indexed {len(images)} screenshots/exports and {len(features)} acceptance rows.')
