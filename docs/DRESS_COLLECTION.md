# Dress collection implementation and validation

## What changed

The original dress remains available to historical documents and orders. New Dress designs default to **Sleeveless Dress**, with an explicit choice of thirteen styles. Every new style supports female XS, S, M, L, XL and XXL: **78 new GLBs**, alongside the existing 108 garments. Existing mannequin files, v2/additions models, template registry, saved records and historical snapshots were not rewritten.

The baseline inspection is recorded in [DRESS_COLLECTION_BASELINE.md](DRESS_COLLECTION_BASELINE.md). Asset hashes, sizes, triangle counts and fit checks are in [dress-asset-coverage.csv](dress-asset-coverage.csv).

| Style | Sleeves | Length | Construction distinction |
|---|---|---|---|
| Sleeveless Dress | None | Knee | Round neckline, darts, back zipper, armhole binding |
| Short Sleeve Dress | Short | Knee | Sewn sleeve caps, round neck, waist seam/band |
| Long Sleeve Dress | Long | Midi | Boat neck, cuffs, skirt folds |
| A-Line Dress | None | Knee | V neck, princess seams, wider hem |
| Fit-and-Flare Dress | Short | Knee | Square neck, close waist, full folded skirt |
| Shift Dress | Short | Above knee | Straighter waist, boat neck, pocket construction lines |
| Sheath Dress | None | Knee | Narrow hem, shaped waist, square neck, princess seams and back zipper |
| Polo Dress | Short | Above knee | Folded collar, short button placket, straight skirt |
| Shirt Dress | Long | Knee | Shirt collar, full button placket, cuffs and waist band |
| Empire Waist Dress | Short | Midi | Raised under-bust seam/band and gathered skirt geometry |
| Maxi Dress | None | Near ankle | V neck, long flared skirt and waist shaping |
| Midi Dress | Short | Below knee | Square neck, waist seam, skirt folds |
| Knee-Length Dress | None | Knee | Boat neck, waist band, moderate skirt flare |

## Architecture and assets

`public/assets/3d/dresses/styles.json` is the shared configuration source for authoring and UI metadata. It declares garment type, subcategory, style/sleeve/length/neckline variants, compatible sizes, template ID, female mannequin compatibility, cloth material defaults and printable regions. `lib/dress-styles.ts` provides the shared lookup and fit rules.

The authoring script reuses the working body importer, regional grading, sewn shoulder/armscye/sleeve construction, collision correction, cuffs, collars and button helpers. New silhouette profiles, neckline drafts, sleeve choices, lengths, raised waist placement, folds and surface-following construction details distinguish the styles. These are drafted panel meshes, not scaled copies of the old tunic. Fabric has zero metalness, 0.88 roughness, cloth sheen, cotton normal detail and thin solidified edges. Narrow seams and details are real geometry. The meshes are static fitted previews; they are not a dynamic cloth simulator.

The largest asset is 747,492 bytes and 32,064 triangles; the collection totals 49,580,980 bytes. Mesh checks report finite coordinates/UVs, no zero-area faces, loose edges or branching edges, and no detected mannequin penetration in the sampled garment vertices and face centers. The smallest measured parent garment clearance is about 4.05 mm. Open neckline, armhole, sleeve and hem boundaries are intentional. Decorative details are not included in the parent collision sampling.

Assets live in `public/assets/3d/dresses/glb/`; metadata and validation records are in its `manifest.json`. Editable geometry sources and plain/checker inspection renders are retained locally in `artifacts/dresses/`. The authoring scripts and shipped assets are tracked; large Blender sources and test artifacts follow the existing ignore rules.

## Editor and UV compatibility

`StudioDocument.dressStyle` is optional. Its absence preserves the historical dress asset/template and twelve-fit contract. A known new style requires category Dress and female fit in both application and database validation. Unsupported combinations are rejected, and the editor and catalog do not offer male mannequins for the new styles.

Each style has its own registered 2048 template, guide PNG/SVG, blank canvas, completed example, mask and six calibrated variants. Exact per-fit masks, bleed masks and outlines come from the final GLB UV triangles. The original shared atlas allocation and version remain compatible; `dressStyle` selects the correct style template. Changing style after adding artwork asks the user to save or discard the current design before starting the new template.

New dress guides and template panel lists include only that style's real printable regions. For example, a sleeveless dress does not label unused sleeve or cuff allocations as editable parts.

Front and back keep bodice and skirt continuous for easy all-over artwork. Sleeved styles add the actual sleeves; long sleeves add cuffs; appropriate waist constructions expose the waist-band region. This keeps the beginner editor familiar while metadata records the construction differences. Panel dimensions are approximate local UV calibrations, not a shop measurement specification.

Modes A (matching atlas), B (panel images) and C (fabric repeats), shared 2D/3D views, uploaded logos, text, independent width/height controls, crop/background editing, direct surface placement, worker composition, package export and saved revisions all use the existing implementation. The new collection adds no separate editor. Guides are editor aids and remain absent from clean exports.

## Catalog, publication and orders

Publishing new styles generates six female fitted atlases. Other garments and historical dresses retain twelve male/female atlases. The style is pinned into the public catalog snapshot and copied into order snapshots. Catalog cards, detail previews, customer customization copies and saved-order previews resolve the correct style; historical documents still use the original models. Long dresses use the existing actual garment-bounds camera fitting.

The migration `20261204_studio_style_variants.sql` is additive and follows the role-check fix. It preserves owner/admin MFA, private source ownership, revision conflicts, review status, immutable published documents and source access rules. It validates known styles, female compatibility and all actual Mode B panels. It changes neither existing records nor RLS policies. The fresh installer contains the same extension. Applied historical migrations were not edited.

The separate local PostgreSQL database has received this migration with an automatic backup. **Hosted Supabase still needs this forward migration before deploying the new application code.** No hosted database or Vercel deployment was changed during this task.

Local demo publication also now reuses its fitted WebP as the catalog base preview instead of serializing the large PNG three times. The lossless draft and clean PNG remain in IndexedDB. `lib/demo-storage.ts` stores repeated raster strings once, using internal references that are resolved before business commands and rendering. This also prevents a new order's pinned snapshot from duplicating every fitted image in localStorage. Existing plain JSON stores remain readable; no data is cleared. A later catalog edit retains the old order's original image. Hosted publication continues using private uploaded assets and asset-reference URLs.

## Validation and evidence

- Asset coverage audit: 78/78 unique assets and hashes, six fits per style, complete templates and fitted masks/outlines.
- Final unit/database suite: **63 passed, 0 failed** (`artifacts/dress-unit-final.log`). Coverage includes real enum role checks, customer denial, MFA requirements, six-fit validation, sleeve/cuff/waist coverage, pinned historical/new order snapshots and lossless image deduplication.
- Browser validation covers 31 distinct scenarios across the main run and focused reruns: all thirteen style choices, all six sizes, female-only fit, desktop/mobile layouts, exact outlines, Modes A/B/C, real uploads, logos/text, clean exports, draft recovery, direct 3D surface placement, safe style changes, publication, checkout and private customization copies. Existing catalog, lower-garment, profile, role, form-error and navigation regressions also passed. One main-run dress checkout was interrupted by a development Fast Refresh while metadata was being edited; its isolated rerun passed, together with the two direct-interaction cases. See `artifacts/dress-browser-validation.log` and `artifacts/dress-interaction-publication.log`.
- The final template cleanup was followed by another successful live all-thirteen-style/six-size check (`artifacts/dress-final-templates-browser.log`).
- Full ESLint and TypeScript checks passed; the normal production build completed successfully (`artifacts/dress-lint-final.log`, `artifacts/dress-types-final.log`, `artifacts/dress-build-production.log`).
- Local PostgreSQL verification passed with fixture changes rolled back; migration status has no pending steps (`artifacts/dress-local-verify.log`, `artifacts/dress-local-status.log`). The running local Studio and a new maxi asset return HTTP 200; anonymous draft access returns HTTP 401.
- Before model: `artifacts/dresses/before/plain_three-quarter.png`.
- Before/after comparison: `artifacts/dresses/before-after.png`.
- Collection overview: `artifacts/dresses/collection-M.png`.
- Individual front/back/side/three-quarter plain and checker renders: `artifacts/dresses/renders/<style>_M/`.
- Actual browser screenshots: `artifacts/dresses/browser/`, including desktop/mobile, each artwork mode, catalog, order and customization-copy evidence.

## Rebuilding

Use Blender 4.2 at the path specified in the builder, or update that path for the authoring machine. Existing hashes are reused unless explicitly forcing a style rebuild. Do not overwrite published asset contracts when introducing a future incompatible collection.

```powershell
# Canonical M inspection build, including plain/checker renders
& 'C:\Program Files\Blender Foundation\Blender 4.2\blender.exe' --background --threads 6 --python scripts/blender/dress_collection.py -- M all --render
python scripts/blender/build_dress_collection.py
python scripts/blender/export_dress_templates.py
python scripts/generate-studio-panel-outlines.py --dresses
python scripts/blender/audit_dress_collection.py
npm.cmd test
```

For a deliberate geometry change, use `--force` on the Blender command, regenerate the manifest with the builder, and rerun template generation and the audit. Style metadata and its SQL allowlist/panel requirements must be updated together through a new migration.

## Remaining limits

- The size chart remains the user-authorized provisional default. Shop-approved measurements and a physical sample fitting are still needed before treating the previews as production fit specifications.
- Existing published dresses without a style remain on their historical model and artwork. Converting those designs requires a new reviewed design; this task does not silently rebind old art or orders to a different silhouette.
- UV guides are print-placement previews, not cutting patterns or seam-allowance documents. Curved surfaces and panel joins need print review; seamless motif registration across seams is not automatic.
- Necklines, sleeves and lengths are separate metadata but offered as thirteen tested style combinations, rather than an untested Cartesian product of every option.
- Collision checks are static sampled tests, not proof of movement fit or every possible manufacturing condition. The collection has no animated cloth simulation.
- Existing source mannequin commercial provenance remains unverified, as already recorded in `ASSET_LICENSES.md`.
- Hosted authenticated upload/publication was not exercised against live customer records. Database behavior is covered by isolated PostgreSQL-compatible regression tests and local PostgreSQL migration verification; browser business workflows use the local demo environment.
