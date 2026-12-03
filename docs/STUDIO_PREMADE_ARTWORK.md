# Premade artwork library

Open **Graphics** in Design Studio, or choose **Browse shapes, patterns & designs**
from the Design tools. The library has searchable **Shapes**, **Patterns** and
**Design layouts** tabs, with previews and color pickers.

| Library | Included artwork |
| --- | --- |
| 12 shapes | Rectangle, circle, triangle, diamond, star, heart, hexagon, shield, lightning bolt, chevron, arrow, stripe |
| 12 patterns | Classic/diagonal/pinstripes, polka dots, checkerboard, chevrons, diamonds, hexagons, waves, crosses, sprinkles, square grid |
| 8 layouts | Double chevron, diagonal sash, chest bands, racing stripes, geometric blocks, sunburst, shoulder bars, shield and star |

Shapes and layouts are native editable layers. Choose the clothing part before
adding one; layouts can also target both front and back. Existing Edit controls
provide shape type, color, position, physical dimensions, rotation, opacity,
stacking, duplication, locking and deletion. Layout elements remain individually
editable. They use the selected fit's panel dimensions when inserted and then
follow the editor's existing centimeter-based layer sizing.

Patterns are transparent, project-authored 512px PNG tiles. Their foreground color
can be changed in the library; fabric color remains visible behind the motif.
Use **Design** for repeat size, rotation and clothing-part coverage. Switching
patterns preserves overlays. If a pattern would replace uploaded base artwork,
the editor asks first. Original uploads remain available, and Undo restores the
previous base. Recoloring reuses the built-in pattern source when safe, avoiding
source-capacity growth; sources used by image layers or edited with cropping are
forked so their artwork stays intact.

The library works with the active upper, shorts or pants editor. Each garment
retains its own layers, patterns, history and saved draft. The guided tutorial now
mentions where to find premade artwork.

## Implementation and compatibility

- `lib/studio-artwork.ts` contains the authored vector paths, repeat motifs and
  layout definitions. No third-party brand artwork or generation service is used.
- `lib/studio-presets.ts` creates validated native layers and raster pattern tiles.
- `components/studio/StudioPresetLibrary.tsx` provides the searchable picker.
- The existing compositor draws native shape paths directly into the same UV
  atlas. Patterns use the existing image-pattern composition pipeline. Actual
  garment masks, bleed, materials, 2D/3D placement and fitted publication remain
  shared with customer uploads.
- Optional `layer.shape` and `pattern.preset/color` fields preserve preset editing
  after saving, recovery and package export/import. Legacy shapes with no kind
  retain their rectangle rendering. Uploaded SVG remains disallowed; only trusted
  UI thumbnails use inline SVG, while pattern uploads are real PNG files.
- The existing JSON draft RPC retains the extra metadata. No database migration,
  RLS change or historical record/asset rewrite is required.

## Evidence

Tests cover every native path's visible output, all garment categories and valid
parts, old rectangle/package compatibility, actual circle atlas pixels, recoloring,
source reuse/forking, saved/reopened presets, base-replacement confirmation,
original preservation, Undo, both-sided layouts and phone lower-garment editing.
The database test saves and reads native shape and pattern metadata through the
existing ownership/MFA/revision-protected RPC.

- [Library and pattern preview](../artifacts/studio-presets/patterns-desktop.png)
- [Upper/lower layouts on phone](../artifacts/studio-presets/lower-layout-phone.png)
- [Native circle atlas](../artifacts/studio-presets/native-circle.png)
- [Focused workflow log](../artifacts/studio-presets-tests.log)
- [Unit/database log](../artifacts/studio-presets-unit-tests.log)
- [Full browser regression log](../artifacts/studio-presets-regression.log)

These are print-preview graphics, not manufacturing cutting patterns. Existing
provisional fit and panel calibration limitations still apply. Rotated/full-panel
layouts deliberately clip at part boundaries; review seams and all relevant fits
before production. Generated QA screenshots/logs remain ignored by Git.

Validation: **50 unit/domain/database checks and 74 browser checks passed**.
The focused four library workflows passed. ESLint passed; see the
[production build log](../artifacts/studio-presets-build.log) for compilation and
TypeScript validation.

Open the local editor at `http://127.0.0.1:3000/designs/studio`.
