# Studio garment additions

## Interaction changes

Catalog **Create design**, administration **Create design / Add design**, and the
historical `/designs/admin?create=1` URL now enter `/designs/studio`. The old creation
dialog has no creation entry point. Existing catalog records still have their
metadata/artwork editor, and the existing custom-order checkout remains available.

The Studio clothing selector distinguishes **Jersey - Short sleeve** and
**Jersey - Sleeveless**. The persisted categories remain `Jersey` for historical
short-sleeve designs and `Sleeveless Jersey` for the new template. Both have real
garment geometry; they do not share an incorrectly masked model.

Upper-garment previews offer **Lower: None / Shorts / Pants**. None is the default.
The lower garment matches the selected sex and size and has its own neutral fabric
materials. Upper artwork is applied only to the primary garment. The camera fits
the combined garment bounds. In the shared editor, logo placement targets the
garment selected in the editing bar. This
selection does not automatically create another order item or change a price.
Standalone pants/shorts and dresses suppress the extra lower control.

Lowers can now be edited in the same workspace using **Edit upper / Edit shorts /
Edit pants**. They have independent textures, histories and saved drafts, and only
the selected garment receives 3D logo placement. See
[the shared outfit editor report](STUDIO_OUTFIT_EDITOR.md) for the current behavior.

When a lower is present, an instance-owned upper mesh receives local radial ease
over the measured lower fabric envelope. This prevents the waist of the lower
from poking through the upper. UV coordinates, source GLBs and cached geometry
remain unchanged. This is a static preview fit adjustment, not a physical cloth
simulation or a manufacturing fit guarantee.

## Asset coverage

| Garment | Male XS–XXL | Female XS–XXL | Action |
| --- | --- | --- | --- |
| Dress Shirt | 6 | 6 | Reused existing fitted assets |
| Polo | 6 | 6 | Reused existing fitted assets |
| T-Shirt | 6 | 6 | Reused existing fitted assets |
| Jersey, short sleeve | 6 | 6 | Reused existing fitted assets |
| Jersey, sleeveless | 6 | 6 | Generated and integrated |
| Blazer | 6 | 6 | Reused existing fitted assets |
| Pants | 6 | 6 | Reused existing full-length assets; integrated as lower option |
| Shorts | 6 | 6 | Generated and integrated |
| Dress | 6 | 6 | Reused existing fitted assets |

Total: **108 garments, 12 matching graded mannequins, 9 UV template families**.
Every supported category now has both sexes and all six sizes. No existing model
or historical template URL was replaced. The existing `v2/manifest.json` remains
the exact hash contract for the original 84 garments.

The additions live under `public/assets/3d/additions/`. Their manifest contains
per-fit SHA256 values, provisional grading records, topology and collision checks.
The shared Studio registry adds distinct template families with actual final-GLB
UV masks, bleed masks, guides, blank canvases and physical panel calibrations.
Sleeveless printable parts are front/back/binding; shorts use front/back/waistband.
Modes A, B and C, logo uploads/crops, saving and fitted publication use these same
template contracts. The template version is the existing UV layout contract;
per-category IDs and geometry hashes distinguish the new assets.

## Rebuilding and visual evidence

Run `python scripts/blender/build_studio_additions.py`, then
`python scripts/blender/export_studio_templates.py --additions`.
The build uses the installed Blender 4.2 executable, the existing graded body
measurement pipeline, sewn panel construction, offline cloth relaxation, collision
resolution, subdivision, fabric thickness, and GLB export. It resumes completed,
hash-matching builds. It never exports over the original garment/body files.

The sleeveless model uses a scoop neck, shoulder straps, open armscyes and narrow
sewn neck/armhole bindings. Shorts use four fitted panels, open hems and an
overlapping elastic waistband. Each fit is built against its own graded body.

Local generated evidence is in `artifacts/garment-additions/`: editable `.blend`
sources, build logs, per-fit validation, plain/checker inspection renders and browser
screenshots. These generated QA files remain ignored by Git, consistent with the
project's existing artifact policy. Runtime GLBs/templates, build scripts and this
report are versionable. Existing mannequin provenance and provisional shop sizing
limitations are unchanged; see `ASSET_LICENSES.md` and the default size chart.

## Database compatibility

`20261204_studio_garment_additions.sql` additively replaces `studio_save` with the
same signature. It adds the two categories and their actual required panels while
retaining all existing ownership, source-asset, revision, MFA and status checks.
There are no record rewrites, deletes, policy bypasses or historical order changes.
The fresh installer includes the same change. The migration has been applied to
the separate local PostgreSQL database; hosted environments need this migration
before saving the new categories. The local website still uses browser demo data;
the separate local PostgreSQL database is verified through SQL tests.

## Validation

| Check | Result |
| --- | --- |
| Unit/domain/database tests | 47 passed |
| Complete browser regression suite | 61 passed, one Chrome worker, software WebGL |
| New garment workflows rerun after the final UV rebuild and outfit adjustment | 5 passed |
| Production build and TypeScript | Passed against the final registry |
| ESLint | Full suite passed; changed outfit/UV tests rechecked |
| Asset audit | All 108 GLB hashes match both manifests and the Studio registry |
| Historical asset preservation | All original 84 garment hashes unchanged |
| New garment technical checks | 24 passes; zero sampled body penetrations |
| Local migration | Applied; 11 ledger entries, none pending, 9 RLS tables and 4 private buckets verified |

The full browser suite covers existing customer measurements, quantity-one and
bulk orders, stock, payments, receipts, production, catalog editing, desktop/mobile
layouts, crop/background tools, direct placement, Modes A/B/C, template downloads,
save recovery, publication and order snapshots. New garment tests exercise both
creation routes, legacy editing, saved/reopened circular logos, approval,
publication with 12 fitted atlases, catalog/order selection, front/back/side views,
male M and female XL fits, standalone bottoms, and every lower choice at 1440px
and 390px. Separate SQL tests apply the upgrade to a populated database and check
ownership, required panels, MFA, revisions and historical snapshot preservation.

The browser business workflows run in the existing local demo environment. They
do not claim live Supabase Auth, production uploads, payment-provider or external
AI-service validation. Local PostgreSQL verification is separate from browser
demo storage.

Evidence:

- [Exact coverage matrix](studio-asset-coverage.csv)
- [Desktop outfit](../artifacts/garment-additions/browser/sleeveless-Pants-Front-1440.png)
- [Mobile outfit](../artifacts/garment-additions/browser/sleeveless-Shorts-Front-390.png)
- [Female XL outfit](../artifacts/garment-additions/browser/female-XL-shorts-1440.png)
- [Standalone shorts](../artifacts/garment-additions/browser/Shorts-1440.png)
- [Standalone pants](../artifacts/garment-additions/browser/Pants-1440.png)
- [Sleeveless plain/checker contact sheet](../artifacts/garment-additions/sleeveless-jersey-contact.png)
- [Shorts plain/checker contact sheet](../artifacts/garment-additions/shorts-contact.png)
- [47-test log](../artifacts/garment-additions/unit-tests.log)
- [61-test browser log](../artifacts/garment-additions/browser-regression.log)
- [Final five-workflow rerun](../artifacts/garment-additions/final-garment-workflows.log)
- [Production build log](../artifacts/garment-additions/production-build.log)

There are 24 editable Blender sources and 432 plain/checker inspection renders.
The contact-sheet review covers every new fit from the front, back and side;
additional closeups and browser combination screenshots were inspected. UV tests
check the actual shoulder triangles to catch collapsed printable coordinates.
Outfit tests verify source/UV preservation and separation of inner/outer cloth
shells after adjustment.

## Remaining limitations

- The shop's final measurement chart is still pending. Fits and physical panel
  dimensions use the previously authorized provisional chart.
- Outfit ease is a static preview approximation. Seam registration, binding
  pattern scale and final production fit still require shop review; these meshes
  and guides are not manufacturing cutting patterns.
- Lower selection is retained on this browser, and upper/lower recovery copies are
  independent. Shorts/pants can be edited alongside the upper and saved/ordered
  separately; selecting a lower does not create a bundled outfit product or add a
  second order item.
- Desktop and mobile layouts were tested in Chrome with software WebGL. Physical
  phone GPU performance is not independently certified. The 24 additional GLBs
  total about 49 MB; only selected fits are loaded.
- Original mannequin redistribution provenance remains unverified, as already
  documented in `ASSET_LICENSES.md`. No additional third-party models were added.
- Hosted databases have not been modified. Apply the new migration after the
  existing Studio migrations before enabling saves for these categories there.

The local launcher is running at `http://127.0.0.1:3000/designs/studio`.
