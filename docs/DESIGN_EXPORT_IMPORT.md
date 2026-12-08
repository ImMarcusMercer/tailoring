# Studio design export and import

Implemented 8 December 2026. Export is available from the download icon beside the Studio menu, and under Advanced tools & export. Import is available on Studio home, through More design actions > Import model, and through the existing advanced package importer.

## Image: printing department reference

Choose **Image - printing reference (.png)**. Studio renders a **3000 x 2100 PNG** containing finished front, back and side views, the design title, clothing type/style, fit, size, base colors and optional department notes. It uses the actual fitted garment geometry and composed artwork; it does not capture editor guides, selection handles or the mannequin.

The image is visibly labelled **REFERENCE ONLY - NOT PRINT-READY ARTWORK**. It is intended for reviewing placement, wording, colors and garment selection with the printing department. The advanced **Export clean PNG** tool remains available separately for the existing technical UV-layout workflow.

When an upper and lower garment are selected, both are included by default. Uncheck the outfit option to export only the garment currently being edited. Reference image rendering requires browser 3D support; an unavailable context produces an error while preserving the design. Model export remains available without WebGL rendering.

## Model: sharing an editable Studio design

Choose **Model - editable Studio design (.glb)**. The file contains:

- Real garment meshes for the selected fit and size, with baked artwork textures and the existing garment materials.
- A versioned `salapangStudio` payload in the GLB scene extras, retaining editable documents, layers, text, colors, pattern settings, original/processed raster images and crop/background-removal state.
- Both garment documents when the outfit option is selected.

Artwork is embedded in the file. Recipients do not depend on the sender's private asset URLs or account access. Sharing a model therefore shares its embedded originals as well as the visible design. Request IDs, ownership, assignments, review decisions, publication status and generation prompts are not transferred.

Studio can import its own exported GLBs and existing portable JSON design packages. A generic external GLB without Studio editing metadata is rejected with an explanation. Studio is not a general-purpose mesh modeller: it restores the validated editable documents onto the registered garment templates. The GLB also contains the finished textured geometry for use by ordinary GLB viewers.

## Recipient workflow

1. Sign in and open Studio home.
2. Select **Import a design model** and choose the shared GLB.
3. Continue editing the restored design. Use **Edit upper** / **Edit shorts** / **Edit pants** for an outfit.
4. Save each garment as a private draft under the recipient's account. Existing submission, approval and publication rules still apply.

Importing inside the editor prompts before replacing unsaved work, with Keep editing, Save and continue and Continue without saving choices. Previous browser recovery slots are archived before a full model import; failed validation does not replace the current document. Home imports are staged in browser storage, then opened as unsaved editable designs. Browser recovery is distinct from saving an account revision.

## Format and validation

- Model/package limit: **64 MB**. Raster sources retain the existing **8 MB / 4096 x 4096** bounds.
- Embedded sources must be decoded PNG, JPEG or WebP. External/private URLs, SVG and invalid image signatures are rejected.
- One garment, or a compatible upper plus shorts/pants in the same fit and size, is supported. Existing document limits of 24 sources and 80 layers per garment remain.
- Import checks GLB magic, version, declared/chunk lengths, embedded metadata, template/document versions, image dimensions and document structure before changing the workspace.
- Untrusted GLB mesh resources are not loaded by the importer. External buffer/image URIs are rejected. Studio reconstructs the editable preview from its own fitted templates.
- Export fetches private originals through the existing authenticated asset endpoints, and fails if a source is unavailable. Import does not bypass role or ownership checks. Saving uploads new artwork under the signed-in recipient's identity.
- No database migration is needed for this feature. Existing business workflows, historical orders and security policies remain unchanged.

## Verification and evidence

The automated round trip exercises a jersey/shorts outfit with independent layers, original and cropped image state, text on the back and a leg number. The exported GLB is inspected for real meshes and embedded 2048-pixel fabric textures. A fresh browser context imports it, edits/saves both garments and verifies there are no reads of the sender's private artwork URLs. Additional browser cases cover a female XL midi dress and standalone pants, inline import and unsaved-work confirmation. Invalid models are checked without replacing the current design.

Evidence is generated in the ignored `artifacts` directory:

- `design-transfer/kit-reference.png`, `dress-reference.png`, `pants-reference.png` — rendered department references.
- `design-transfer/kit.glb`, `dress.glb`, `pants.glb` — actual exported models.
- `design-transfer/recipient-mobile.png` and `recipient-preview.png` — recipient workspace and rendered preview.
- `export-unit.log`, `export-full-unit.log`, `export-browser.log`, `export-regressions.log`, `export-lint.log`, `export-typecheck.log`, `export-build.log`.

The browser tests use isolated local demo contexts; they do not constitute a live multi-account Supabase deployment test. Manufacturing fit remains subject to the existing provisional size chart, and the department PNG is a reference rather than a cutting pattern or print-ready production file.

Completed checks: **100 unit/database/static tests**, **3 export/import browser scenarios** and **23 existing editor regressions** passed. The browser cases also verify exporting only the selected lower garment and render the recipient's mobile preview before capturing evidence. ESLint, TypeScript and the production build passed. No database or production deployment changes were needed.
