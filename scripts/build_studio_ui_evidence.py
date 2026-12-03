"""Index real browser evidence for the UI revision; no app/database writes."""
from pathlib import Path
import csv
import hashlib
import html
import json

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'artifacts/studio-ui'
preserved = []
for name in ('asset-coverage.csv', 'mannequin-coverage.csv'):
    with (ROOT / 'artifacts/design-studio' / name).open(encoding='utf-8') as file:
        rows = list(csv.DictReader(file))
    for row in rows:
        relative = row['asset'].replace('\\', '/').lstrip('/')
        path = ROOT / ('public/' + relative if relative.startswith('assets/') else relative)
        if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest() != row['sha256']:
            raise RuntimeError(f'Preserved asset differs from accepted matrix: {path}')
    preserved.append({'matrix': name, 'matching_assets': len(rows)})
(OUT / 'asset-preservation.json').write_text(json.dumps(preserved, indent=2) + '\n', encoding='utf-8')
features = [
    ('Guided clothing entry and skip', 'entry-1440.png', 'Real registry clothing/fit/size and solid color'),
    ('3D-first desktop editing', 'editor-1440.png', 'Preview focus; contextual rail/drawers'),
    ('Mobile tool sheets', 'inspector-390.png', 'Preview-first phone UI and bottom tools'),
    ('Contextual inspector', 'inspector-1440.png', 'Readable labels, proportions, dimensions and placement'),
    ('Logo preparation', 'logo-crop-desktop.png', 'Real crop/mask pipeline, original retained'),
    ('Part-focused 2D layout', 'layout-1440.png', 'Resize/rotate handles and keyboard controls'),
    ('Progressive Advanced tools', 'advanced-1440.png', 'Full atlas, exact transforms and exports remain'),
    ('Review and submit', 'review-desktop.png', 'Coverage and quality gates, no implied order'),
    ('Touch placement/review', 'touch-review-390.png', 'Mobile touch context, real UV raycast and orbit restoration'),
    ('Pattern, logo and text', 'pattern-logo-text-desktop.png', 'Shared compositor on the real garment'),
    ('Pants and incompatible clothing', 'pants-female-XXL-logo.png', 'Actual female XXL garment, visible leg logo and saved-template guard'),
    ('Clean atlas export', 'presentation-clean.png', '2048 PNG; no editor controls baked in'),
    ('Base replacement / undo', None, 'Browser asserts overlays/originals preserved and old base restored'),
    ('Save/reopen/import/export', None, 'Existing regression assertions and unsaved guards'),
    ('Save failure / retry', None, 'Local storage fault injection preserves edits and honest status'),
    ('Camera / mesh reuse', None, 'Position inspection and GLB response count across texture/view edits'),
    ('Security and business regression', None, 'Local unit/PostgreSQL/RLS and complete browser suite'),
]
with (OUT / 'feature-coverage.csv').open('w', newline='', encoding='utf-8') as file:
    writer = csv.writer(file)
    writer.writerow(['feature', 'evidence', 'verified_scope'])
    writer.writerows((name, 'after/' + image if image else 'browser-tests.log', scope) for name, image, scope in features)
figures = []
for folder in ('before', 'after'):
    cards = []
    for path in sorted((OUT / folder).glob('*.png')):
        relative = path.relative_to(OUT).as_posix()
        cards.append(f'<figure><a href="{relative}"><img loading="lazy" src="{relative}" alt="{html.escape(path.stem)}"></a><figcaption>{html.escape(path.stem)}</figcaption></figure>')
    figures.append(f'<h2>{"Before: prior editor" if folder == "before" else "After: revised studio"}</h2><section>' + ''.join(cards) + '</section>')
(OUT / 'index.html').write_text('''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Design Studio UI before and after</title><style>body{font:16px/1.55 system-ui;background:#f0f5f2;color:#203d32;margin:28px}a{color:#176b54}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(310px,1fr));gap:18px}figure{margin:0;background:white;border:1px solid #d9e3dc;border-radius:12px;padding:12px}img{width:100%;height:360px;object-fit:contain}figcaption{font-size:13px;padding-top:8px}h1{letter-spacing:-.03em}</style><h1>Salapang Design Studio UI revision</h1><p>Actual local browser captures with real garment assets. Open each image for the original resolution.</p><p><a href="../../docs/DESIGN_STUDIO_UI_REVISION.md">Implementation and limitations</a> · <a href="feature-coverage.csv">Feature matrix</a> · <a href="browser-tests.log">Final browser results</a> · <a href="unit-tests.log">Unit/security results</a></p>''' + ''.join(figures) + '</html>', encoding='utf-8')
counts = {folder: len(list((OUT / folder).glob('*.png'))) for folder in ('before', 'after')}
(OUT / 'gallery-summary.json').write_text(json.dumps(counts, indent=2) + '\n', encoding='utf-8')
print(counts)
