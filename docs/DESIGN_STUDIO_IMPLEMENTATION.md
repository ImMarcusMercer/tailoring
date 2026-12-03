# Salapang Design Studio implementation

The customer interface has since been reorganized into a garment-first guided
studio. See [the UI revision report](DESIGN_STUDIO_UI_REVISION.md) for the current
controls, before/after screenshots and UI acceptance results. The architecture,
asset matrices, storage and security requirements below still apply.

The current garment expansion and creation routing are documented in
[Studio garment additions](STUDIO_GARMENT_ADDITIONS.md). Coverage is now 108
garments across nine UV template families, including sleeveless jerseys and shorts,
with optional shorts/pants in upper-garment previews. See the
[exact asset matrix](studio-asset-coverage.csv).
The upper and lower can now be edited together on the same page; see
[the outfit editor report](STUDIO_OUTFIT_EDITOR.md) for controls, independent
draft saving, recovery and validation evidence.
The first-visit spotlight guide and replayable **?** help control are described in
[the tutorial report](STUDIO_TUTORIAL.md).
The searchable shapes, patterns and editable layout library is documented in
[the premade artwork report](STUDIO_PREMADE_ARTWORK.md).

The Studio home menu, exact fit-specific panel outlines and independent width/
height handles are documented in [the workspace and home report](STUDIO_WORKSPACE_AND_HOME.md).

The main-toolbar AI Design tool, flat print prompts, preview/apply flow and
Backspace/Delete shortcuts are covered in [the AI artwork report](STUDIO_AI_ARTWORK.md).

Background save/publication rendering, asynchronous encoding and targeted draft
reads are described in [the save responsiveness report](STUDIO_SAVE_PERFORMANCE.md).

Implementation branch: `feature/salapang-design-studio`.
This implements the consolidated brief in `salapang-design-studio-complete-agent-prompt.md`.
Earlier uncommitted work was preserved. The pre-studio tracked diff and an
untracked-file inventory are in `artifacts/design-studio/`. No deployed data,
production assets, historical orders, environment files or Git history were reset.

## Product and architecture

`/designs/studio` is the shared customer/administrator editor. It exposes exactly
three base modes: A, UV-ready artwork/browser design; B, ordinary panel images;
and C, fabric repeat or solid color. Logos, images, shapes, text, names and numbers
are layers in every mode. All modes use one document schema, compositor and R3F
renderer. Routine customization does not invoke Blender or a paid service.

The source tray, canvas and properties support uploads, drag/drop, panel
assignment, numeric/keyboard alternatives, movement, sizing with aspect lock,
rotation, opacity, visibility, locking, duplicate/delete, ordering, alignment,
explicit mirroring, four-corner mesh-warp correction, undo/redo and per-panel
base-color confirmation. Arrow keys move the selected 2D layer; Shift increases
the increment. Selected-layer 3D placement pauses orbit; surface clicks/drags
resolve UV0 to canonical panel coordinates. Source drops raycast the visible
garment. Body and hardware hits do not place artwork. Placement is constrained
to one panel; seam-crossing layers warn and clip. Arbitrary seamless projection
across multiple islands is not claimed.

`lib/studio-document.ts` validates the versioned contract. `studio-compositor.ts`
produces throttled 1024 px previews and deterministic 2048 px final atlases.
Layers clip to named panel regions; an alpha mask exported from the final UV
triangles plus four-pixel bleed limits printable coverage. Transparent input
pixels receive the selected fabric color, never holes in opaque clothing.
Guide labels, selection outlines and crop controls are editor-only. The final
atlas binds to fabric material slots while hardware, normals, roughness and
lighting remain independent. Cached scene geometry is shared; owned materials
and textures are disposed. Composition cancellation prevents stale previews.
The final visual pass tightened the directional shadow frustum, increased its
map to 2048 pixels and adjusted bias to remove mannequin self-shadow banding.

The immutable `retail-panels-v2` geometry namespace remains resolvable. Studio
templates use `retail-panels-v2-uv1`. The registry contains all seven discovered
categories, two fits and six actual sizes: Dress Shirt, Polo, T-Shirt, Jersey,
Blazer, Pants, Dress × male/female × XS/S/M/L/XL/XXL. It does not substitute S–XL
or silently change garment categories. A design with artwork requires a new
draft before changing to an incompatible garment template. Compatible fit/size
switches preserve the artwork and use local panel measurements to recompute
layer UV footprints.

## Discovery and reused assets

The catalog categories in `components/DesignPages.tsx`, size constants and schema
in `lib/shop.ts`, seed data, database schema and migrations agree on the seven
categories and XS–XXL size range. `unisex` remains an order-personalization value;
it does not invent a third mannequin. No shop-approved measurement chart exists
in the repository. The user authorized provisional dimensions earlier. Bodies
retain the supplied pose and stature with regional grading; fit and centimeter
placement are explicitly approximate until shop calibration.

The existing 84 garment meshes and 12 graded bodies were reused after the earlier
Oxford benchmark, collision checks and visual reviews. Editable sources and
3,780 nine-view/five-condition renders remain under `artifacts/garment-quality/`.
See `docs/GARMENT_QUALITY_2026-12-02.md`. They use shaped sewing panels and baked
offline drape, rather than the old box/cylinder construction. Blender 4.2.3 LTS
and community MCP protocol 16/add-on 2.0 were connected and queried. A temporary
mesh was created/deleted successfully. Telemetry and external libraries and
generators were off; the authoring server binds to 127.0.0.1:9876. No new Blender
installation or external model download was needed.

The old rectangular-rendering path is isolated in `Garment3D.Model` and
`useModelArtwork`, for historical uploaded GLBs using `Print_Front`/`Print_Back`.
The new `TemplateModel` path loads separate garment/body GLBs and maps the atlas
onto `Fabric_Atlas`/`Fabric_Trim`. It creates no logo planes. The former
`createGarmentAtlas` fixed graphic placement remains for pre-studio front/back
records. Studio snapshots bypass that placement and use the complete atlas.
Existing catalog entries can be copied into private Mode B layers, or Mode A
when already versioned studio atlases, without overwriting their originals.

`scripts/blender/export_studio_templates.py` reads actual final GLB UV triangles
and exports seven sets of PNG/SVG guides, blank canvas, example, alpha mask and
bleed mask. Its registry pins all 84 garment hashes, approximate per-variant
panel dimensions, material names, panel bounds, orientation and layout version.
The SVG guide is a real UV wire guide, not an illustrative sewing pattern.
`export_studio_seams.py` extracts shared final vertex positions with different
UV coordinates into per-template `seams.json` files. These are actual preview
seam correspondences; they do not supply production seam allowance. Preview
UVs are not manufacturing cutting patterns, and motif registration still
requires manual review.

## Logos and raster preparation

`StudioCropper` is an interactive, non-destructive local cropper with rectangle,
square and circle shapes, draggable crop/resize handles, pan, zoom, rotation,
numeric alternatives, undo/redo, reset/cancel and checker/light/dark previews.
Circle exports use real antialiased RGBA masks. Rectangle/square retain
intentional backgrounds. The original image and crop/mask state remain editable.
Source coordinates determine export pixels. Crop zoom reduces effective source
resolution for PPI calculation; interpolated pixels do not count as detail.

Background removal is deterministic edge-connected color removal with picker
and tolerance, plus erase/restore strokes. It preserves enclosed white regions
by default. It is not semantic AI segmentation; photographs, low contrast and
JPEG edges can require manual correction. No private artwork is sent to an
external service. SVG is rejected, including spoofed MIME uploads. The UI
explicitly explains that cropping and background removal are different actions.

The server uses patched Sharp to validate raster signatures, decoded dimensions,
pixel count, frames, bytes, orientation and normalized PNG output. Source limits
are 8 MB, 4096 px per side and 16,777,216 pixels; final normalized PNG is also
limited to 8 MB. Local brush work and repeat-tile allocations are bounded.
There are at most 24 sources, 80 layers and a 24 MB portable JSON package.
Portable packages contain validated raster data and editor JSON; no archive or
arbitrary SVG/HTML parsing is involved. ZIP/PSD/PDF are not imported. Template
version/dimension mismatches are rejected; plain PNG layout compatibility still
requires the user's explicit preview confirmation.

## Persistence, review and business integration

`20261203_design_studio.sql` is additive. It adds private drafts, immutable
revisions, validated asset metadata, studio snapshot columns and a before-insert
order snapshot trigger. Existing order mutation functions, pricing rules and
approval restrictions are retained. No customers receive custom-order or catalog
publishing privileges. No new production offering or price is invented.

Authenticated owners can save their drafts and submit them. Staff can read
review work; only owner/admin with AAL2 can refine other users' drafts, approve,
reject or publish. Saves compare expected revisions and reject conflicts.
Published drafts are immutable; duplicate them for changes. Publishing requires
the current approved revision and the administrator's actual shop price, fabric
and description. It creates a normal published catalog design. Public snapshots
expose the atlas and pinned revision, not private source documents. Order items
pin that snapshot so later catalog changes do not alter historical artwork.
Publication additionally bakes all 12 fitted atlases from the approved layer
document. Catalog and order previews resolve the matching fit/size output, so
logo footprints are recomputed rather than scaling a single published atlas.
The database validates output ownership and complete fit/size coverage; saving
a new document revision invalidates previous fitted outputs.
Order details can display the saved revision independently of current artwork.

Storage is the private `studio-private` bucket. Direct authenticated client
metadata/object writes are denied so clients cannot bypass raster validation.
The authenticated upload API uses an existing server-only Supabase secret or
service-role writer after ownership, origin, size and rate checks. Reads use the
user's session and RLS. Customers can read their own draft's source references,
including authorized administrator additions, but cannot enumerate unrelated
sources. Published atlases and a customer's pinned order atlas remain readable
without granting access to originals. No service credential enters a client
bundle. Endpoint processing is synchronous and bounded, with a two-job
per-process concurrency limit and a per-account 60-upload/10-minute check.

Browser recovery autosaves to IndexedDB and is partitioned by account ID.
**Save draft** writes an explicit account revision. Demo mode intentionally uses
IndexedDB and the existing demo shop command path; production uses the real
Supabase API/RPCs. Demo tests are not evidence of hosted-service configuration.
Saved revisions are never silently overwritten after a conflict. Autosave is
browser recovery, not continuous cloud synchronization.

The existing Cloudflare generation route remains staff-authorized. Its new
`panel-artwork` prompt requests flat orthographic panels without mannequins,
shadows or baked folds. Previous generation modes remain compatibility paths.
Generated outputs can open in Mode B as preserved sources, with prompt metadata
and the originating request ID. Studio submission/review/publication updates
that existing request through artwork-review, artwork-approved and approved
states. Failed/unconfigured generation leaves manual uploads usable. Independent
panel generation never replaces the customer's other edited layers.

## Setup and rollback

For existing databases, apply `20261202_custom_design_requests.sql` if needed,
then `20261203_design_studio.sql`, after the existing v1.3/checkout migrations.
Back up the hosted database before applying them. The updated `setup_v1.3.sql`
includes them for fresh installations, and `verify_v1.3.sql` checks installation.
No hosted migration was run by this implementation.

Configure the normal Supabase URL/publishable key and the existing **server-only**
`SUPABASE_SECRET_KEY` or `SUPABASE_SERVICE_ROLE_KEY` for normalized private writes.
Keep `NEXT_PUBLIC_DEMO_MODE=false` for a connected deployment. Existing Cloudflare
variables are optional; ordinary customization works without them.

Set `NEXT_PUBLIC_DESIGN_STUDIO_ENABLED=false` and rebuild to disable the studio
route/navigation while keeping the legacy catalog, uploads and orders. Do not
drop the new tables, bucket or snapshot columns: preserve saved customer data
and historical atlas access. Historical GLBs and asset URLs remain untouched.
No deployment, commit, push or production mutation was performed.

## Customer and administrator instructions

1. **External UV design:** choose Mode A and the garment. Download PNG/SVG guide,
   blank canvas and metadata. Design inside panels, hide the guide and export a
   2048 × 2048 PNG. Upload it, inspect every panel and confirm layout/coverage.
2. **Browser design:** choose Mode A → Design in browser, fill base color and add
   shapes, images, logos and text on panels. Export clean PNG or editable package.
3. **Ordinary images/AI:** choose Mode B, select a panel and upload. Split combined
   front/back sheets if needed. Crop/remove background, set fit/fill or correct
   four corners. Review each mapping. Supply unseen panels or explicitly confirm
   base color. Photos cannot reveal occluded design detail.
4. **Fabric:** choose Mode C, upload a repeat tile or choose solid color. Adjust
   repeat centimeters, rotation and offsets; select whole garment or panels.
   Inspect repeat joins. Add logos/text using the same layer tools.
5. **Ordinary logo:** upload PNG/JPG/WebP. Keep intentional background, crop a
   circle/square/rectangle, or remove edge-connected background. Refine with
   erase/restore. Apply, choose a wearer-relative preset, then drag on 2D/3D or
   use numeric controls. Check PPI and seam warnings. Save and submit for review.
6. **Administrator:** open the submitted draft, review sources/missing regions,
   refine and approve the saved revision, enter shop catalog details and publish.
   Customers then select the design through ordinary checkout, including required
   individual jersey details for quantity one and larger quantities.

## Verification and unresolved issues

Final measured results, feature/asset matrices and evidence links are recorded
below. Full hosted Auth/Storage testing, real
mobile GPU measurements and live Cloudflare generation must not be inferred
from local demo or PostgreSQL tests.

Commercial redistribution rights for the supplied base mannequins were not
documented. `ASSET_LICENSES.md` records their hashes and this unresolved provenance
requirement. No CC0 license is assumed. Garments, generated UV assets and fixtures
were authored locally; no new third-party model was downloaded.

Provisional body measurements and local UV-derived dimensions do not establish
true-to-size manufacturing fit or precise production placement. New text uses bundled Noto Sans under SIL OFL 1.1. Historical Arial metadata remains supported. The geometry currently exceeds the brief's suggested triangle targets;
measured load/memory results and exact counts are reported rather than claiming
an unmeasured frame rate. Physical low-memory phones still need testing.

Large existing binary assets are retained locally. Before committing the full
library, use reviewed object storage or Git LFS for GLB/Blend files; no history
rewrite or binary migration was performed. Multi-user hosted sessions and signed
storage behavior remain deployment acceptance checks. The provided existing
jersey image is a shaded render, so faithful flat production-artwork recovery
remains unavailable; manual Mode B correction is deliberately honest about it.

## Acceptance records

Open [the screenshot and evidence gallery](../artifacts/design-studio/index.html).
It contains 26 real browser captures/exported PNGs, including all three modes,
the working cropper, manual mask restoration, direct 3D placement, publication,
the pinned order revision, and external-template front/back results. Geometry
before/after captures and the 3,780 retained renders are indexed separately in
[the garment quality gallery](../artifacts/garment-quality/index.html).

The complete machine-readable matrices are:

- [84 garment variants](../artifacts/design-studio/asset-coverage.csv): each
  category/fit/size, exact asset/hash, technical result, visual review, render
  count, canonical mapping, provisional fit and unresolved source-body rights.
- [12 mannequin variants](../artifacts/design-studio/mannequin-coverage.csv):
  fit/size, exact asset/hash, regional grading and measurement status.
- [22 acceptance areas](../artifacts/design-studio/feature-coverage.csv):
  pass/blocked, verified scope, limitations and evidence per feature.

| Garment | Male sizes | Female sizes | Assets / compatible UV mappings |
| --- | --- | --- | --- |
| Dress Shirt | XS, S, M, L, XL, XXL | XS, S, M, L, XL, XXL | 12 / 12 |
| Polo | XS, S, M, L, XL, XXL | XS, S, M, L, XL, XXL | 12 / 12 |
| T-Shirt | XS, S, M, L, XL, XXL | XS, S, M, L, XL, XXL | 12 / 12 |
| Jersey | XS, S, M, L, XL, XXL | XS, S, M, L, XL, XXL | 12 / 12 |
| Blazer | XS, S, M, L, XL, XXL | XS, S, M, L, XL, XXL | 12 / 12 |
| Pants | XS, S, M, L, XL, XXL | XS, S, M, L, XL, XXL | 12 / 12 |
| Dress | XS, S, M, L, XL, XXL | XS, S, M, L, XL, XXL | 12 / 12 |

Technical/visual asset acceptance is distinct from commercial rights and shop
fit approval. Neither is implied by an asset resolving successfully.
The final [coverage verification](../artifacts/design-studio/coverage-verification.json)
rechecked all 96 files and their SHA-256 hashes against these matrices. There are
86 retained editable `.blend` sources, including the two Oxford benchmarks.

### Test commands and evidence

Run from the repository root, with dependencies installed:

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
$env:PLAYWRIGHT_CHANNEL='chrome'
$env:PLAYWRIGHT_SOFTWARE_GPU='true'
npx.cmd playwright test --workers=1
npm.cmd run build
npm.cmd audit --json
python scripts/build_studio_evidence.py
git -c core.whitespace=trailing-space,space-before-tab,cr-at-eol diff --check
```

Unit/domain/PostgreSQL/security checks: **35 passed**, no skipped tests. Tests
execute the additive migration inside PGlite with separate customer/admin/MFA
contexts, including absent-MFA fail-closed behavior, cross-account access,
private source references, expected revision conflicts, 12 fitted atlas outputs,
and archived-catalog order access. Raster tests decode real files with Sharp,
check signatures/limits/metadata stripping and inspect transparency. These are
local tests, not evidence that a hosted migration was applied.

Browser coverage includes existing business workflows, quantity-one jersey
validation and individual quantity cards, historical previews, all three studio
modes, real crop/export pixels, package round trips, failed AI/manual fallback,
WebGL failure, and the reviewed-design-to-order path. Publication creates all
12 fitted atlases, and orders pin the saved revision. The final extra Mode A
round-trip test caught and fixed a missing confirmation checkbox; both client
and database already enforced that confirmation. Its external PNG submission
now passes without fetching new geometry.

| Check | Observed result |
| --- | --- |
| Complete Playwright regression suite | 44 passed, 4.8 minutes |
| Studio rerun after final shadow/capture changes | 11 passed, 2.3 minutes |
| Unit/domain/PostgreSQL/security suite | 35 passed, none skipped |
| TypeScript / Next route type generation | Passed |
| ESLint | Passed |
| Next 16.4.5 production build | Passed |
| Dependency audit | Zero vulnerabilities |
| Asset existence and exact hash verification | 96 / 96 passed |
| Whitespace check | Passed |

The focused [final studio run](../artifacts/design-studio/final-studio-tests.log)
includes all studio cases plus the downloaded-template round trip. The catalog
and saved-order tests wait for the real garment to finish loading before taking
screenshots. The full 44-case run preceded only the final lighting refinement
and stricter screenshot waits; the 11-case run exercised those final changes.
The [machine-readable verification summary](../artifacts/design-studio/verification-results.json)
records these results. The configured local development server was restored at
`http://127.0.0.1:3000/designs/studio`; an anonymous request returned the existing
sign-in page with HTTP 200, as expected. Normal authentication remains required.

Raw logs: [browser](../artifacts/design-studio/acceptance-browser-tests.log),
[template round trip](../artifacts/design-studio/template-roundtrip-tests.log),
[unit/security](../artifacts/design-studio/unit-tests.log),
[type check](../artifacts/design-studio/typecheck.log),
[lint](../artifacts/design-studio/lint.log),
[production build](../artifacts/design-studio/build.log),
[dependency audit](../artifacts/design-studio/final-dependency-audit.json).
Earlier exploratory logs retain failures that were subsequently corrected;
the files linked here identify the acceptance runs. Benign development-server
color/image warnings are retained in the raw browser log.

### Measured performance

Installed Chrome with SwiftShader software WebGL, local development server,
emulated viewport; these are observed samples, not physical mobile benchmarks.
The browser reported 201,016 rendered triangles, three geometries and three
textures for the sampled jersey/body scene. Combined GLB transfer was
3,541,570 bytes. Detailed resource timings and JS heap observations are in
[390 px](../artifacts/design-studio/performance/390.json) and
[1440 px](../artifacts/design-studio/performance/1440.json).
The [complete mesh budget inventory](../artifacts/design-studio/mesh-budgets.json)
records actual bytes and triangle counts for all 96 assets. JS heap is not GPU
memory. No fixed FPS, real-phone load time or low-memory guarantee is claimed.

| Viewport | Garment ready | Observed JS heap | Last 1024 px composition |
| --- | --- | --- | --- |
| 390 px | 1,800 ms | 58.3 MiB | 75 ms |
| 1440 px | 2,193 ms | 47.8 MiB | 27 ms |

These final samples include the 2048 px shadow map. Other local checks ran
concurrently during part of the measurement; timings are environment-specific.

### Files, migration and dependency changes

[The implementation file inventory](../artifacts/design-studio/implementation-files.txt)
lists the editor, cropper, compositor, raster pipeline, API routes, SQL, renderer
integration, tests, scripts and documentation. New served assets are under
`public/assets/3d/studio/` and the licensed font under `public/fonts/`. Existing
geometry and `.blend` sources remain in their original versioned locations.
Pre-existing work is separately recorded in `pre-studio.patch` and
`pre-studio-untracked.txt`; the inventory does not attribute that work to this
studio implementation.

`20261203_design_studio.sql` is additive and has not been applied to the hosted
database. The existing custom-design-request migration remains a prerequisite.
Sharp 0.35.6 is the new direct processing dependency. Next/eslint-config-next
were patched to 16.4.5, Zod to 4.6.7, and compatible vulnerable transitives were
updated. The final npm audit reports **zero vulnerabilities**. Noto Sans is
bundled with SIL OFL 1.1, its source notice and SHA-256. See
[asset licensing](../ASSET_LICENSES.md) for the separate unresolved mannequin
rights and all asset/software attribution.

### Remaining acceptance work and practical limits

1. **Hosted setup:** apply the documented additive migrations after a database
   backup, configure the existing server-only Supabase writer secret, and run
   real customer/admin sessions against hosted Auth and Storage. Verify signed
   asset URL expiry, concurrent updates, historical orders and host request-size
   limits. Local PostgreSQL and demo passes do not replace this acceptance.
2. **Mannequin redistribution:** supply the source bodies' commercial license
   evidence or replace them with a commercially cleared source. Reusing supplied
   files does not establish permission to distribute them commercially.
3. **Fit calibration:** supply shop-approved male/female XS–XXL measurements.
   Current regional grading and local UV-derived centimeter mapping are
   provisional, as authorized. The previews and templates are not cutting
   patterns, print-production certification or guaranteed physical fit.
4. **Device performance:** test physical phones, especially low-memory devices.
   Current body/garment geometry exceeds the suggested triangle targets.
   Decimation/LOD requires a new reviewed asset version and collision/UV review;
   it must not silently replace pinned historical assets.
5. **Live generation:** configure and exercise the existing optional Cloudflare
   provider. Its unavailable-service path and manual correction are tested;
   no successful live Cloudflare generation is claimed. The supplied shaded
   jersey cannot recover hidden or undistorted production artwork.
6. **Image limits:** background removal is deterministic edge-connected color
   masking, with manual erase/restore, rather than semantic segmentation.
   Seam-crossing art is constrained and clipped to the selected panel; duplicate
   and align on neighboring panels for manual continuation. Pattern direction
   and seam registration need visual review. Browser autosave is recovery;
   explicit Save draft creates an account revision.
7. **Asset packaging:** the large authored GLB/Blend library is still local.
   Review Git LFS or object-storage packaging before committing it. No binary
   history rewrite, deployment or production record mutation was performed.

The remaining items are explicitly blocked or limited in the feature matrix;
the implementation is not represented as commercially cleared, production-fit
validated or deployed. Rollback uses the feature flag described above while
retaining all tables, private sources and order snapshots.
