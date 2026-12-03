"""Write the evidence matrix only after coverage and explicit inspections pass."""
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
ART=ROOT/'artifacts/garment-quality'
coverage=json.loads((ART/'coverage.json').read_text())
for key in ('generated_records','technical_passes','complete_render_sets','visually_reviewed','complete_before_sets'):
    if coverage[key]!=84:raise RuntimeError(f'{key} is incomplete: {coverage[key]}')
if not coverage['all_hashes_match']:raise RuntimeError('Asset hashes do not match evidence')
manifest=json.loads((ROOT/'public/assets/3d/v2/manifest.json').read_text())
lines=[
    'All 84 variants have passing technical checks, complete nonblank 384 px',
    'render sets and explicitly recorded image inspections against their final',
    'asset hashes. This is provisional preview review by the coding agent; it',
    'does not replace shop fit/styling approval or the unavailable production',
    'customer-artwork acceptance case.',
    '',
    '| Check | Result |',
    '| --- | --- |',
    '| Garment GLBs / graded body GLBs | 84 / 12 |',
    '| Nine-view, five-condition render sets | 84; 3,780 actual inspection images |',
    '| Before comparison replays | 84 × 3 views; 252 images |',
    '| Editable Blender sources | 86: 84 variants and 2 Oxford benchmarks |',
    '| Unit, database, domain and static checks | 29 passed after final geometry rebuild |',
    '| Full browser suite | 33 passed |',
    '| Preview and UI/UX follow-up after toolbar change | 16 passed |',
    '| Type checking, ESLint, optimized production build | Passed |',
    '| Whitespace diff check | Passed |',
    '',
    'Browser workflows use the local demo workspace and installed Chrome with',
    'software WebGL. They do not establish hosted Auth/Storage or live payment',
    'service behavior. The full browser suite preceded the final XS/S and seat',
    'geometry correction; the corrected final binary assets then passed the',
    '29-check suite and all per-variant technical/render/visual checks. No UI',
    'code changed after the 16-test follow-up and final production build.',
    '',
    'Each row below links its 45-image sheet and editable source. All rows share',
    'the provisional chart, reference-only jersey and unconfigured Cloudflare',
    'limitations described above. Pattern seams can change motif direction at',
    'sewn panel boundaries; this is not a print-registration manufacturing tool.',
    '',
    '| Garment | Sex | Size | Technical | Image inspection | Renders | Before replay | Editable source |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |'
]
for record in manifest['variants']:
    identity=record['category'].lower().replace(' ','-')+'_'+record['sex']+'_'+record['size']
    prefix='../artifacts/garment-quality/'
    lines.append(f"| {record['category']} | {record['sex']} | {record['size']} | Pass | [Inspected]({prefix}contacts/{identity}.jpg) | 45/45 | [3 views]({prefix}before-replay/{identity}/front.jpg) | [.blend]({prefix}sources/{identity}.blend) |")
path=ROOT/'docs/GARMENT_QUALITY_2026-12-02.md'
text=path.read_text()
start=text.index('The exact current counts and per-variant review status are generated in')
path.write_text(text[:start]+'\n'.join(lines)+'\n')
print('Final report: 84 reviewed rows')
