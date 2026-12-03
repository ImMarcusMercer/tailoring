# Salapang 3D asset generation

## Panel garments (v2)

The current implementation is `quality_garments.py` plus `garment_release.py`.
It reads the supplied bodies in `models/`, constructs sewing panels, joins
explicit seam pairs, relaxes the garment with offline cloth, bakes the result,
and exports metres/Y-up GLBs under `public/assets/3d/v2/`. It does not use the
legacy primitive clothing generator below.

The editable default grading parameters are in
`provisional-size-chart.json`. M uses each supplied body's actual dimensions;
other sizes change torso circumference, shoulder width and limb girth
independently, blending arm transitions with the source skin weights while
preserving source stature and pose. This is provisional
preview sizing, not a shop-approved fit chart. Replace it and regenerate when
the shop chart arrives. Original GLBs remain byte-identical.

From the repository root, using Blender 4.2.3 or a compatible version:

```powershell
python scripts/blender/make_quality_textures.py
& 'C:/Program Files/Blender Foundation/Blender 4.2/blender.exe' --background --threads 6 --python scripts/blender/quality_garments.py -- audit
& 'C:/Program Files/Blender Foundation/Blender 4.2/blender.exe' --background --threads 6 --python scripts/blender/quality_garments.py -- benchmark male
& 'C:/Program Files/Blender Foundation/Blender 4.2/blender.exe' --background --threads 6 --python scripts/blender/quality_garments.py -- benchmark female
& 'C:/Program Files/Blender Foundation/Blender 4.2/blender.exe' --background --python scripts/blender/garment_release.py -- gate
```

Inspect the Oxford nine-view/five-condition sets and technical gate before
continuing. A successful export or gate does not replace visual review. Then
run the releases **sequentially**, to avoid competing GPU contexts:

```powershell
& 'C:/Program Files/Blender Foundation/Blender 4.2/blender.exe' --background --threads 6 --python scripts/blender/garment_release.py -- male M --all-sizes
& 'C:/Program Files/Blender Foundation/Blender 4.2/blender.exe' --background --threads 6 --python scripts/blender/garment_release.py -- female M --all-sizes
python scripts/blender/quality_report.py
```

For a resumable build with an isolated Blender process and log per variant, use
`python scripts/blender/build_quality_range.py`. It records only variants with
passing technical checks, matching asset hashes and 45 nonempty renders in
`artifacts/garment-quality/range-build-state.json`. Rerunning it resumes the
same revision. Remove the relevant completed entry when deliberately changing
that category's construction. Changing the chart, atlas layout or source body
invalidates the saved range automatically. `--seed-male-m` is for the initial migration of
already inspected male M evidence; ordinary rebuilds should omit it.

Baseline comparison replays can be reproduced with:

```powershell
node --import tsx scripts/blender/baseline_preview.ts
& 'C:/Program Files/Blender Foundation/Blender 4.2/blender.exe' --background --threads 6 --python scripts/blender/render_baseline.py
```

`--remaining-sizes` skips M. Supply a quoted category as the third argument
to rebuild one garment, for example `-- female XL 'Dress Shirt'`.
`--no-render` is only for iteration, not final validation.

The release saves editable `.blend` files for every variant, per-variant JSON
checks, actual render evidence and contact sheets in
`artifacts/garment-quality/`. `index.html` is the local evidence viewer.
`public/assets/3d/v2/manifest.json` carries file hashes, measurements, UV
regions and validation state. The shared atlas contract is
`lib/garment-atlas-layout.json`. Keep full source designs separate from the
reusable cotton normal texture.

The final December 2 report is `docs/GARMENT_QUALITY_2026-12-02.md`.
Use `refresh_contact_sheets.py <explicit variant ids>` during incremental
inspection, then `record_visual_review.py <explicit inspected ids>` only after
actually inspecting those images. Reviews are bound to the asset hash.
Run `quality_report.py` again after recording reviews. The final evidence
matrix can be refreshed with `finalize_quality_document.py`, which refuses
incomplete coverage. Source chart changes require full regeneration.

The existing repository jersey image is a shaded garment render, not flat
production artwork. Its fabric-color crop is explicitly a reference-only
fixture; it does not count as recovered customer artwork. The AI fixture was
generated with the built-in image tool, then converted to WebP for the editor.
It does not validate the separately configured Cloudflare generation service.

## Archived primitive generator (v1)

The historical generator below creates primitive preview assets. Retain its
outputs for old URLs and historical references; do not use them as the quality
benchmark or overwrite the v2 assets with them.

Run from the repository root with Blender 4.5 LTS:

```powershell
& 'C:\Users\Earl\Tools\Blender-4.5.10\blender-4.5.10-windows-x64\blender.exe' --background --factory-startup --python scripts/blender/generate_salapang_assets.py -- public/assets/3d
```

The output includes a manifest, editable `.blend` source, 12 mannequin GLBs, and 84 garment/fit GLBs. These are display-preview assets, not production sewing patterns; shop measurement validation remains required.
