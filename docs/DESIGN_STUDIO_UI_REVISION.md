# Design Studio UI revision

The editor at `/designs/studio` now prioritizes the clothing preview and reveals
tools as needed. This presentation revision uses the existing document schema,
compositor, assets, upload validation, persistence, authorization and publication
workflow. No garment, body, UV layout, source artwork, environment configuration,
database record or historical order was replaced. No database migration or new
dependency is required for this revision.

## Experience and decisions

- New designs start with clothing, fit, actual size and color. Setup is skippable.
  Returning browser drafts open directly in Customize. Saved account revisions
  remain available through **More → Saved designs**.
- The default workspace is a large straight-on **3D Preview**. The compact tool
  rail offers Design, Logos, Text, Graphics and Uploads. Tools and the inspector
  scroll independently. The shop navigation/header is collapsed only inside the
  studio; Designs remains a clear exit. The main navigation's longest matching
  route is the only active item.
- Design offers **Choose color or pattern**, **Upload clothing images**, and
  **Upload a design template**. Internal C/B/A identifiers and saved contracts
  remain compatible. Switching a populated base asks whether to keep or replace
  its artwork; originals and independent overlays remain. Undo restores the prior
  composition. Older untagged full-panel images are explicitly described as
  replacement candidates. Newly created layers have an optional `purpose` tag;
  old documents without it still parse. This is an additive JSON field, not a
  database migration or a new document version.
- Logos upload directly onto clothing with a constrained, approximately 8 cm
  wearer-left chest default and preserved aspect ratio. The inspector provides
  optional crop/removal, placement presets, readable dimensions, rotation,
  opacity, locking, duplication and deletion. A transparent logo needs no crop.
  Pants use a wearer-left leg default; other clothing parts use their compatible
  centered default.
- **Place on clothing** makes orbit/placement explicit. Actual mesh UV raycasts
  drive placement and dragging. Releasing a successful placement restores orbit;
  Escape and Cancel also leave placement mode. The viewer has front/back/side,
  rotate/pause, zoom, reset and mannequin controls. These controls occupy their
  own area rather than covering the garment. Texture edits preserve the camera;
  Reset and clothing/fit/size changes can refit it.
- **2D Layout** defaults to a named clothing part, with visible corner resize and
  rotation handles, selection feedback and arrow-key movement. It uses the same
  atlas and normalized coordinates. A wide-screen split view is optional. The
  complete atlas, guide/grid switches, raw coordinates, image fit, mirroring,
  four-corner correction and timing diagnostics are under **Advanced**.
- **Review** summarizes the design, fit/size, missing parts and quality warnings.
  Existing coverage confirmations, administrator review and publication gates
  still apply. Submission explicitly means shop review, not an order or approval.
  Publication and normal checkout retain the existing fitted atlas/order snapshot
  behavior.

The header distinguishes unsaved edits, browser recovery and explicitly saved
account revisions. Save failures leave editable state intact and allow retry.
Leaving, starting another design, opening another draft, importing over changes
or changing an incompatible clothing template requires an explicit save/discard
decision. Browser unload also protects unsaved edits. The undo snapshot timing
was corrected so the history records the previous document before updating its
reference. Crop-dialog Escape propagation was corrected so focus returns to the
trigger without closing its inspector.

Numeric controls format display values without modifying stored precision until
edited. Empty/out-of-range/invalid values never replace valid document numbers.
The inspector offers **Fit inside clothing part** for oversized or rotated art.
Low-resolution warnings use plain language; effective PPI remains in Advanced.
The existing cropper retains source pixels, real circle alpha, rectangle/square,
zoom/pan/rotation, erase/restore, background removal and undo/redo.

## Using the revised studio

1. Choose clothing, fit, size and color, then **Start customizing**. A plain
   garment is already usable; no upload or template download is required.
2. For a logo, choose **Logos → Browse files**. It appears on the chest at a
   sensible size. Use the Edit panel to crop a circle/square/rectangle, preserve
   its original background, remove a plain background, or refine erase/restore.
   Use **Place on clothing** for direct placement, or a named placement preset.
3. For a fabric, choose **Design → Choose color or pattern** and upload a repeat
   tile. Adjust repeat size/rotation and Apply to. Pattern offsets are in
   Advanced; logos and text remain separate above it.
4. For ordinary artwork or an AI draft, choose **Upload clothing images**, then
   the Front/Back slots. More clothing parts offers the supported sleeves, collar
   and other panels. Edit crops/fits and Advanced combined-sheet/corner tools
   correct the mapping. Review requires missing parts to be supplied or
   intentionally assigned fabric color. Existing staff-authorized AI generation
   remains in Advanced and does not replace the manual path.
5. For external design software, choose **Upload a design template**, download
   the real compatible guide and export unchanged 2048×2048 layout without guide
   labels. Upload finished design and inspect every surface. **Design here** opens
   the built-in part workspace. More → Advanced tools & export contains SVG,
   blank canvas, metadata, clean PNG and editable package round trips.
6. **Save draft** creates an account revision. **Review** shows warnings and
   coverage before **Submit for review**. Administrators use Shop review &
   publication in that same Review screen. A published design then uses existing
   catalog selection and checkout; historical orders retain their saved version.

## Responsive and accessible behavior

Desktop uses a flexible preview, contextual tool drawer and collapsible
inspector. Tablet uses overlay panels. Phone shows the preview first, bottom
tools and bounded editing sheets. Entry/review may scroll vertically on phones;
the customization workspace stays bounded. Tested viewports are 1440×900,
1280×720, 768×1024 and 390×844. The separate touch test uses Chromium's touch/mobile
context, not just a resized desktop viewport. It is still an emulation, not a
physical-device acceptance test.

Inputs have labels, focus indicators, status announcements, numeric alternatives,
and dialog focus trapping/restoration. Crop/dialog Escape is contained. The
existing reduced-motion and WebGL-unavailable behavior remains. Upload targets
support browse and drop, using the same actual PNG/JPEG/WebP validators and 8 MB
limit. SVG is intentionally rejected. No new image service or external transfer
was introduced.

## Verification and evidence

Open the [before/after gallery](../artifacts/studio-ui/index.html). Before captures
show the actual prior editor at all four widths plus the prior cropper. After
captures include entry, editor, inspector, crop, 2D layout, Advanced, Review, a
pattern/logo/text design, and touch review. Screenshots come from browser
interaction with the real GLBs and compositor, not mock interfaces.

| Check | Final observed result |
| --- | --- |
| Complete browser regression run | 55 passed, 7.7 minutes, one worker |
| Additional pants / incompatible-template check | 1 passed, 16.6 seconds including server startup |
| Unit, PostgreSQL and security checks | 38 passed, none skipped |
| TypeScript and Next route types | Passed |
| ESLint | Passed |
| Production build | Passed |
| Preserved geometry hashes | All 84 garments and 12 bodies match |
| Before/after evidence | 5 before captures and 38 after captures/exports |

The additional family check exercises actual female XXL pants, verifies visible
logo pixels on a leg, changes compatible fit/size, and confirms that switching
to Dress Shirt requires a decision and retains the saved pants design. That
check established the pants-specific leg default. The complete 55-case run
and this additional targeted check are separate runs, not a single claimed
56-case run.

Evidence: [browser regression log](../artifacts/studio-ui/browser-tests.log),
[family check](../artifacts/studio-ui/family-test.log),
[unit/security log](../artifacts/studio-ui/unit-tests.log),
[type check](../artifacts/studio-ui/typecheck.log),
[lint](../artifacts/studio-ui/lint.log),
[production build](../artifacts/studio-ui/build.log), and
[asset hash verification](../artifacts/studio-ui/asset-preservation.json).
The [verification summary](../artifacts/studio-ui/verification-results.json)
records the final results in machine-readable form.

The first complete run exposed a stock test that reloaded before its asynchronous
save had reached the displayed ledger. It now waits for the saved balance before
asserting reload persistence; both the targeted retry and final complete run
passed. No stock business logic was changed. A separate parallel graphics plus
database check exhausted a local Node process's memory. Final browser checks ran
with one worker and database/build checks ran separately. Those earlier logs are
retained as `browser-tests-initial.log`, `browser-tests-parallel.log` and
`unit-tests-parallel-memory.log`; they are not the final acceptance logs.

Local software-rendered load/heap samples are in
[390 px](../artifacts/studio-ui/performance/390.json) and
[1440 px](../artifacts/studio-ui/performance/1440.json). These observations do not
establish physical-phone performance, GPU memory or a fixed frame rate.

Commands used from the repository root:

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
$env:PLAYWRIGHT_CHANNEL='chrome'
$env:PLAYWRIGHT_SOFTWARE_GPU='true'
npx.cmd playwright test --workers=1
npx.cmd playwright test tests/studio-ui.spec.ts --grep 'clothing families' --workers=1
npm.cmd run build
python scripts/build_studio_ui_evidence.py
git -c core.whitespace=trailing-space,space-before-tab,cr-at-eol diff --check
```

Browser tests use the authorized local demo and fixtures. Checkout tests create
only demo browser records, never actual customer orders. PostgreSQL/RLS tests
remain local PGlite tests. Nothing in these results implies a hosted migration,
real multi-account Storage session or live paid AI invocation.

## Changed files and preservation

| File | Change |
| --- | --- |
| `components/DesignStudio.tsx` | Guided entry, tool routing, contextual editing, review, honest save state, navigation guards and undo correction; reused processing/storage/publication functions |
| `components/studio/StudioControls.tsx` | Upload targets, bounded display-only numeric formatting, focused dialogs and human panel names |
| `components/studio/StudioLayoutCanvas.tsx` | Part-focused atlas view, actual 2D selection/resize/rotation, pointer and keyboard interaction |
| `components/Garment3D.tsx` | Optional studio camera/sex-control configuration, camera preservation, placement completion, zoom/reset and local inspection metrics; existing consumers retain defaults |
| `components/StudioCropper.tsx` | Concise beginner guidance and Escape focus behavior; existing processing retained |
| `components/ShopNavigation.tsx` | One longest-matching active route |
| `app/studio.css`, `app/layout.tsx` | Scoped responsive studio shell and styles |
| `next.config.mjs` | Hide the development-only badge so it cannot cover phone tools; compile/runtime errors still surface |
| `lib/studio-document.ts` | Optional backward-compatible layer purpose |
| `lib/studio-ui.ts` | Logo defaults, safe base-method replacement, friendly names and fit-inside calculations |
| `tests/studio.spec.ts`, `tests/studio-templates.spec.ts` | Existing assertions adapted to discoverable new controls |
| `tests/studio-ui.spec.ts`, `tests/studio-ui.test.ts` | Beginner, responsive/touch, manipulation, camera, precision, undo, failure/retry and presentation coverage |
| `tests/smoke.spec.ts` | Await the saved stock ledger before reload; retain the existing persistence and over-reservation assertions |
| `scripts/build_studio_ui_evidence.py` | Reproducible before/after gallery and feature evidence matrix |

Pre-revision source copies and tracked diff are retained under
`artifacts/studio-ui/before-source/` and `pre-revision.patch`. The copies use `.txt`
suffixes so they are not compiled as duplicate application modules. Existing
uncommitted work was preserved on `feature/design-studio-ui-revision`.

The renderer still uses the same 84 garments, 12 bodies, compatible UV templates,
fabric materials and separate hardware. The compositor, source-image processing,
server API security, Supabase policies, catalog and order contracts remain in
place. See [the system implementation report](DESIGN_STUDIO_IMPLEMENTATION.md)
for the underlying asset matrices, setup, provenance and rollback details.

## Remaining limitations and deployment

- Placement is constrained to one clothing part. Seam crossings clip and warn;
  use separate aligned copies for continuation. Arbitrary seamless projection is
  not implemented or implied by the revised UI.
- Physical dimensions and body grading remain provisional pending shop-approved
  calibration. Templates are preview UVs, not manufacturing cutting patterns.
- Background removal remains local edge-connected color masking with manual
  erase/restore. It is not semantic AI; difficult backgrounds require manual work
  or a transparent PNG. SVG remains unsupported for customer uploads.
- Phone/touch and WebGL checks are local Chrome/SwiftShader emulation. Physical
  low-memory devices, GPU behavior and all browser engines remain deployment QA.
  The scoped shell uses modern CSS `:has()`; older unsupported browsers are not
  certified by these tests.
- Existing hosted setup requirements remain: the prior additive studio migration,
  appropriate server-only storage credentials, and real Auth/Storage acceptance.
  No hosted migration or deployment was performed for this revision. Existing
  live-provider configuration and mannequin commercial-license provenance remain
  external acceptance items, as documented in the system report.
- The three-to-five-action beginner path is a design target exercised in browser
  automation, not a measured user study or a claim about real participant timing.

No production data changes, asset regeneration, new paid service, commit, push or
deployment was performed. The existing studio feature flag continues to provide
rollback without dropping saved designs or historical order snapshots.

The normal configured local server was restored at
`http://127.0.0.1:3000/designs/studio`. An anonymous health request returned the
existing sign-in page with HTTP 200, preserving authentication. Test-only demo
environment overrides were not written into `.env.local`.
