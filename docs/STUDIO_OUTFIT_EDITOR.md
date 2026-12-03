# Editing uppers and lowers together

Choose **Shorts** or **Pants** in the preview's **Lower** selector, then use
**Edit upper / Edit shorts / Edit pants** above the workspace. Both garments stay
visible in the same 3D scene. The selected garment owns the current color/pattern,
uploads, cropped logos, text, graphics, layer inspector, undo/redo, 2D panels,
template downloads, exports and review controls.

Each garment remains an independent draft and catalog product. **Save draft**,
approval and publication apply to the garment named in the header and selected in
the editing bar. They do not overwrite the other garment or introduce an outfit
bundle/order item. Save each garment separately using the existing workflow.

## Implementation

- `components/DesignStudio.tsx` coordinates retained upper/shorts/pants sessions.
  Only one shared editor and one 3D canvas are mounted at a time. Switching the
  lower type retains the other lower's work, including history and draft revision.
- The existing editor was extracted to `components/StudioEditor.tsx`. All editing,
  export, save, review and publishing operations use the existing implementations
  and document schema, rather than a second simplified lower editor.
- `components/Garment3D.tsx` accepts a controlled lower selection, a separate lower
  atlas and the active editing target. Only the selected garment receives direct
  placement raycasts; both atlases stay on their own fabric materials. Upper ease
  over the lower remains preview-only and does not alter source assets or UVs.
- Lower preview sex/size follow the upper. Switch to **Edit upper** to change the
  shared fit. This prevents mismatched bodies or lower garments while editing.
- Account drafts remain independent existing records. Browser recovery has separate
  upper/shorts/pants keys scoped to the signed-in user, and per-key writes are
  serialized across editor switches. Switching flushes the outgoing recovery copy.
  Reload starts with the recovered upper; the selected lower can then be reopened.
- On small screens, switching tools closes the overlapping artwork inspector.
  Camera fitting waits for orbit controls, including when cached models load
  immediately after an editor switch.

No database schema, RLS policy, RPC contract, historical order or garment model
was changed for this editor update. Hosted use of the new garment categories still
requires the previously documented garment-additions migration.

## Evidence

The desktop/mobile workflow checks exercise separate upper, shorts and pants names,
text, circular logo cropping, colors, saves, type switching, None/re-add, 2D waistband
editing, browser reload recovery and retained undo history. A separate real 3D
placement check saves the changed lower UV position and verifies the upper has no
added layer. The existing 47 unit/domain/database checks also pass.

- [Desktop editor](../artifacts/outfit-editor/editing-shorts-1440.png)
- [Phone editor](../artifacts/outfit-editor/editing-shorts-390.png)
- [Lower 2D waistband](../artifacts/outfit-editor/shorts-waistband-1440.png)
- [Direct lower placement](../artifacts/outfit-editor/direct-lower-placement.png)
- [Unit test log](../artifacts/outfit-editor-unit-tests.log)
- [Browser regression log](../artifacts/outfit-editor-regression.log)

Final validation:

| Check | Result |
| --- | --- |
| Unit/domain/database suite | 47 passed |
| Full browser regression | 64 passed |
| Focused outfit checks after final fit/placement corrections | 4 passed |
| Placement and design-mode regression after pointer feedback correction | 7 passed |
| Production build / TypeScript | Passed |
| ESLint | Passed |

The focused checks also verify that starting a new lower retains a female XL
upper's fit. A missed 3D click now keeps placement active instead of reporting a
false success. Browser recovery is marked resumable only after initialization,
so an early editor switch cannot treat an unfinished recovery as a loaded session.

Additional logs: [focused outfit checks](../artifacts/outfit-editor-final.log),
[placement/design modes](../artifacts/outfit-editor-placement-regression.log),
[production build](../artifacts/outfit-editor-build.log).

The local server is running at `http://127.0.0.1:3000/designs/studio`.

Each retained garment session also remembers its workspace view (3D Preview,
2D Layout or Split view). Switching between upper, shorts and pants restores
that garment's last selection; a garment opened for the first time defaults to
3D Preview. This preference lasts for the current editor session. The focused
browser check in `tests/studio-view-memory.spec.ts` covers all three views,
repeated garment switches and removing the lower preview.

Sizing remains provisional, and outfit ease is a static preview rather than a
physical production-fit simulation. Browser testing uses Chrome/software WebGL;
physical phone GPU performance is not independently certified.
