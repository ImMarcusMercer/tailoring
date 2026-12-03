# Studio home, garment boundaries and independent resizing

## Entry and saved work

`/designs/studio` is now the Studio home menu. Customers and staff can start a
new design, browse their own saved designs, search them, view the 12 most recently
updated matches, and continue browser recovery work from this device. The menu
uses the existing authenticated draft endpoint or the isolated demo's IndexedDB;
it filters ownership by the current account. Administrator review of other
customers' designs remains available through the existing editor workflows.

The editor lives at `/designs/studio/editor`. New design explicitly starts blank;
opening a saved revision bypasses unrelated browser recovery. Missing or forbidden
drafts display an error and return link without overwriting the browser draft.
The old `?design=…` customization links redirect to the editor, preserving catalog
customization. Existing direct query links for drafts/recovery are also supported.

Studio home in the editor header flushes browser recovery before navigating.
Unsaved changes retain the existing save/discard confirmation. Browser recovery
and saved account revisions are labeled separately. First-use tutorials start
when entering the editor, rather than interrupting the home menu.
Starting a new design keeps unmatched, meaningful prior browser work as a
separate recoverable entry, so it does not silently replace an unsaved design.

## Actual cloth boundaries

Every one of the 108 shipped garment fits has an editor mask and an outline
under its template's `boundaries/` directory. Generated from the garment's actual
UV0 triangles, they include neckline openings, hems and panel edges. Each panel
is outlined independently so adjoining UV islands cannot hide a side seam.
Selected fit changes load the matching boundary assets.

The 2D panel view and full atlas view always show these boundaries; cloth artwork
is masked for display and unused space appears gray. The optional allocation
guide remains separate. Boundaries never enter the texture compositor, exports,
saved documents, published atlases or historical orders. Failed boundary loads
show a clear message and prevent blind 2D dragging until reloaded.

Regenerate after an intentional garment UV change with:

```powershell
python scripts/generate-studio-panel-outlines.py
```

The script reads models and writes only editor PNGs. `--outline-only` rebuilds
outlines from already generated masks. Existing model files, registry, template
versions, production masks, geometry and UVs remain intact. These are exact
preview UV boundaries, not manufacturing seam allowances or approved cutting
patterns; size/centimeter calibration remains provisional.

## Width and height controls

Selected artwork has four corner handles, four edge handles and a rotation
handle. Left/right edges change width; top/bottom edges change height. Corners
keep proportions. Edge resizing uses the artwork's local axes after rotation,
and each gesture is one Undo step. The pointer's initial canvas frame is retained
during dragging so layout/status changes cannot make a resize jump.

The numeric Width/Height fields are independent by default. Keep proportions
can link them for image sources. An independent image resize uses stretch fit
so the rendered artwork follows the changed dimensions. Locked layers and
read-only designs remain protected; artwork CM limits are retained.

## Validation

- `tests/studio-boundaries.test.ts`: all 108 fits have nonempty 1024px RGBA masks
  and outlines, with both occupied and unused UV space.
- `tests/studio-workspace-revision.spec.ts`: desktop/phone home, owned and recent
  designs, saving/reopening, browser recovery, blank new designs, rotated width
  and height gestures, Undo, and actual unused-space pixels in the layout.
- Existing editor tests now enter `/designs/studio/editor` explicitly; catalog
  and Studio navigation still go through the home menu.
- [Unit checks](../artifacts/studio-workspace-unit.log)
- [Browser regression](../artifacts/studio-workspace-regression.log)
- [Navigation/menu focused checks](../artifacts/studio-workspace-final.log)
- [Final corrections and preservation checks](../artifacts/studio-workspace-corrections.log)
- [TypeScript](../artifacts/studio-menu-types.log) and [ESLint](../artifacts/studio-menu-lint.log)
- [Desktop home](../artifacts/studio-workspace-revision/home-1440.png)
- [Phone home](../artifacts/studio-workspace-revision/home-390.png)
- [Outlines and resize handles](../artifacts/studio-workspace-revision/outline-and-handles.png)

Browser verification uses Chrome/software WebGL and desktop/mobile viewports.
Physical phone GPU performance is not independently certified. The menu pages
through owner-filtered draft summaries without fetching private artwork or full
editable documents. The existing full-document endpoint behavior is retained for
editor/review workflows; all reads continue to use authenticated RLS.
The local browser runs use the isolated demo and IndexedDB. Database security
checks use the local test database; live hosted Supabase Auth/Storage and its
paginated library response were not exercised in this environment. No database
migrations or security policies were changed for this revision.

Final browser results: **85 distinct scenarios passed across the full run and
focused reruns**. The initial 84-case run had 79 passes and five failures: two
obsolete exit-link expectations, two tests assuming garment switches reset the
view, and a duplicate accessibility label on transient card renderers. Navigation
and remembered-view assertions were corrected, and card render surfaces are now
decorative/inert until their accessible image is ready. All five cases passed
on rerun. An additional missing-draft preservation case also passed. The focused
six-case rerun had one overly broad alert selector, corrected to exclude Next's
route announcer; its rerun passed. There are no unresolved failures.

The final unit/domain/database suite has **52 passing checks**. The
[production build log](../artifacts/studio-workspace-build.log) records compilation
and TypeScript validation. Desktop/phone screenshots above were visually reviewed.
Full ESLint passed. The [local launcher check](../artifacts/studio-workspace-launcher-check.log)
also passed after restarting: menu HTTP 200, actual garment rendering, draft
save/reopen, and protected backend endpoints still returning 401 to demo users.
The local server is running at `http://127.0.0.1:3000/designs/studio`.
