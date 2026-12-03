# Studio save responsiveness

Saving previously composited a 2048px atlas and synchronously encoded a PNG on
the browser UI thread. It also loaded the full draft collection after each save;
browser recovery read the entire collection to find one recovery row. Unrelated
save-status changes could invalidate the expensive 3D scene. On larger artwork
these operations could delay painting, scrolling and status feedback.

## Changes

- Save and publication render/encode in a dedicated background worker using
  OffscreenCanvas. The preview and worker use one shared compositor through a
  renderer adapter, including fonts, UV masks, crop alpha, warps and physical sizes.
- Unsupported worker/canvas/font environments use the same renderer with small
  cooperative yields and asynchronous PNG encoding. Errors retain unsaved edits.
- The worker closes decoded bitmaps and releases its output canvas. It is reused
  for later saves, with explicit error and timeout handling.
- Hosted atlas uploads accept the produced Blob directly, avoiding PNG → base64
  → bytes conversion. Local recovery still uses the existing document/storage
  format; asynchronous FileReader prepares the saved atlas URL.
- Originals are deduplicated and uploaded with at most three concurrent requests.
  Revision writes still occur after all uploads succeed.
- Browser recovery and direct draft opening use targeted IndexedDB reads. Saved
  design lists load only when requested. Data, database version and keys remain.
- Dirty comparison validates and compares source strings directly, avoiding large
  JSON copies of embedded images. Existing optional/default/trim semantics remain.
- Stable placement callbacks and memoized scene content prevent save-progress
  updates from repeatedly rendering the 3D mannequin. Actual texture, fit,
  lower-garment, camera and interaction changes still update the preview.
- The save-status area reports rendering, encoding, uploads and saving phases.
  Conflicting writes remain disabled while saving.
- Save updates browser recovery before reporting success, avoiding a stale
  recovery copy when reloading immediately after a fast save. A remote save
  response also cannot overwrite newer edits that already exist in memory.

No database migrations, authorization policies, business records, saved designs,
atlas resolution or garment/UV assets were changed. Saves still take time for
rendering, storage and network transfers; this change targets UI stalls rather
than promising instant saves.

## Verification

`tests/studio-save.spec.ts` verifies background/fallback engines, animation frames
while saving, zero IndexedDB `getAll` reads during saving, the unchanged document,
2048px output and saved-vs-exported pixel fidelity for Noto Sans and warped alpha
artwork. The fallback comparison was pixel-identical. Worker rendering differed
by more than one channel value in approximately 0.0016% of channels, at raster
edges; overall image structure, colors, placement, masks and dimensions match.

The same checks passed against a production build on an isolated loopback demo
server, including the actual bundled worker under the production CSP. This
verification build temporarily used demo process variables; `.env.local` and
production authentication settings were not changed.

- [Development worker/fallback checks](../artifacts/save-fidelity-tests.log)
- [Final production worker/fallback and publication checks](../artifacts/save-production-final-tests.log)
- [Recovery, failed saves, titles, overlays and outfit regression](../artifacts/save-regression-tests.log)
- [Publication/checkout-selection check](../artifacts/save-production-final-tests.log)
- [Upload deduplication/concurrency check](../artifacts/save-upload-tests.log)
- [Full unit/domain/database checks](../artifacts/save-unit-tests.log)
- [Worker pixel fidelity](../artifacts/save-performance/worker-fidelity.json)
- [Fallback pixel fidelity](../artifacts/save-performance/fallback-fidelity.json)
- [Production verification build](../artifacts/save-production-build.log)
- [Normal production build](../artifacts/save-final-build.log)
- [TypeScript](../artifacts/save-performance-types.log) / [ESLint](../artifacts/save-performance-lint.log)

Final validation: 56 existing unit/domain/database checks and the new upload-pool
check passed. Nine targeted editing/recovery regressions, two development save
fidelity cases and three final production save/publication cases passed. Normal
production compilation, TypeScript and full ESLint passed. The local server was
restarted after verification; see the [launcher check](../artifacts/save-launcher-check.log).

## Measurement limits

The first diagnostic capture recorded about 7.3 seconds and a 1.9-second maximum
frame gap, but also overlapped pending preview work. It is not a clean before/
after benchmark. Later settled runs used twelve image layers, four warped logos
and twelve older browser drafts. Background saves completed in roughly 2.5–3.2
seconds with animation frames continuing. Installed Chrome used software WebGL;
residual frame gaps of roughly 0.4 seconds occurred in those heavier emulated GPU
runs. These are local diagnostics, not production latency guarantees. Actual
phone GPU performance and live authenticated Supabase upload latency were not
measured. The saved-image and production worker checks are deterministic tests;
the timing samples are diagnostic artifacts under `artifacts/save-performance/`.
