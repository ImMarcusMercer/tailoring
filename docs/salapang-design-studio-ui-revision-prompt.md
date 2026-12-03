# Salapang Design Studio — Beginner-Friendly UI/UX Revision

## Mission

Revise the existing Design Studio at `/designs/studio` in the Salapang Tailors Next.js application. Turn the current technically functional but crowded texture editor into a polished, approachable clothing customization experience. The intended user is a first-time customer who may have no experience with graphic design, 3D software, UV mapping, or image editing.

This is an implementation task, not a proposal. Inspect the current repository, components, state management, renderer, compositor, existing design packages, asset registry, authentication and draft/review workflows first. Read the prior complete Design Studio implementation prompt if present. Use the attached current screenshots as the before-state reference if available. Implement the revised interface and verify real functionality. Do not replace working features with static mockups or remove capabilities simply to make the screen look cleaner.

## 1. Existing issues to address

The supplied screenshots show a four-column editor with narrow asset and layer panels, visible raw coordinates and long decimal values, native file inputs, UUID-like names, many buttons competing for attention, a full texture atlas shown by default, a top-down 3D camera, duplicated fit controls, header overlap, and substantial wasted space when the inspector extends below the other panels. Both Designs and Design Studio appear highlighted in the navigation. A sample layer is approximately 92 × 90 cm and spans the front panel, demonstrating why sensible logo defaults and understandable sizing controls matter. The pattern example also retains an oversized front layer while repeating the image elsewhere; this could be intentional layer persistence, so inspect rather than assume a compositor defect.

The garment geometry and surface mapping appear substantially improved; preserve functioning models and renderer. Do not regenerate assets or migrate the database unless a demonstrated requirement demands it. The screenshots do not establish whether all existing features work; verify before changing them.

## 2. Product principles

- Make the garment the focus, not its UV atlas.
- Use familiar language and progressive disclosure. Default to simple controls; expose advanced tools only when requested.
- Use the application's existing visual identity, green accent, typography, component system and responsive conventions. Do not introduce an unrelated visual theme or unnecessary component library.
- Prefer direct manipulation, meaningful defaults and visible results to numerical configuration. Every drag interaction must have a click/tap and keyboard alternative.
- Avoid separate editing pipelines. All three starting methods and all customization layers must continue to use the shared design state, texture compositor and renderer.
- Never silently discard user work, change design meaning, stretch artwork, switch incompatible templates or imply a preview is production-calibrated when it is not.

## 3. Guided entry experience

Provide a lightweight, skippable three-stage journey:

1. **Choose clothing** — select the garment, fit (male/female as supported), size and starting color. Show a preview and only real supported options from the asset registry. If a user has an existing draft, open it directly in the editor.
2. **Customize** — open a unified editor with the garment already loaded, and offer a simple starting-method chooser. Allow going back without losing work. Starting with a plain color should require no upload.
3. **Review and submit** — show the garment from front/back and other available views, design name, selected fit/size, artwork quality warnings and any incomplete panel/review requirements. Save draft or submit using the existing authorized workflow. Do not imply an order was placed or a design approved when it has only been submitted for review.

Avoid a mandatory multi-page wizard for returning users; use a compact step indicator, entry panel or equivalent appropriate to the existing app. Users must be able to change garment settings from the editor, with compatibility checks and explicit confirmation before destructive changes.

## 4. Rename the three starting modes

Keep the existing internal mode identifiers and serialization contracts if practical, but remove the A/B/C jargon from beginner-facing UI.

| Existing mode | Customer label | Helper text |
|---|---|---|
| A — UV-ready artwork | Upload a design template | Use artwork made for this clothing template, or design here. |
| B — Panel images | Upload clothing images | Add front and back designs, or use an existing AI design draft. |
| C — Fabric or solid | Choose color or pattern | Start with a plain color or repeat a fabric image. |

On entry, show these as three friendly options with visual thumbnails and examples, not permanent giant tabs across the workspace. Default to a plain garment for a new blank design (unless existing business rules require otherwise). In the editor, keep the current method accessible under **Design** or **Change base design**. Switching methods must preserve logos, text and other independent overlays when compatible; explicitly offer to keep or replace base artwork. Do not silently carry a former full-panel base layer into a new mode if the user chose to replace it. Never delete the original sources. Undo should restore the prior state.

### Template upload

Offer **Download template** for the selected compatible garment, a completed example, brief instructions and **Upload finished design**. Keep template ID/version, exact layout and resolution validation internally; surface clear actionable mismatch errors. Explain that the template must not be rearranged and guide labels should be removed before export. Offer **Design here** to use the built-in panel editor without external software. Don't claim that arbitrary same-sized PNGs have verified layout compatibility. Keep the 2D template editor available for this path.

### Clothing images

Provide clearly named Front and Back upload slots, with sleeves/collar or other supported panels available under **More clothing parts**. Support separate files and existing AI design drafts; reuse the existing conversion workflow. Show the result, offer crop/fit controls and identify missing or approximated surfaces. Never suggest that unseen details can be reconstructed exactly. Provide clear pending/review states for incomplete mappings. Keep manual corner correction available under advanced controls.

### Color or pattern

Show accessible color swatches, a custom color picker and **Upload fabric pattern**. Preview repeat scale, rotation and offset immediately. Default to full printable coverage or clearly defined selected parts using the actual garment mapping. Preserve logos and text above the base pattern. Provide a simple **Apply to** selector (whole garment or supported parts); retain advanced seam alignment and repeat settings when already implemented. Do not promise seamless matches across UV islands unless verified.

## 5. Main editor layout

Adopt a garment-first editor inspired by familiar design tools without copying another service's branding. On desktop, use the available viewport efficiently:

```text
┌─────────────────────────────────────────────────────────────────────┐
│ ← Designs   Design name  • Saved   Undo Redo   More   Save   Review │
├─────────────────────────────────────────────────────────────────────┤
│ Jersey ▾     Male ▾      M ▾                     Help / Tips        │
├────────────┬───────────────────────────────────────┬────────────────┤
│ Design     │             3D Preview | 2D Layout    │ Edit / Layers  │
│ Logos      │                                       │                │
│ Text       │           Large garment preview       │ Contextual     │
│ Graphics   │                                       │ properties     │
│ Uploads    │                                       │                │
│            │      Front  Back  Side  Rotate        │                │
│ Tool panel │      Reset   Zoom   Mannequin         │                │
└────────────┴───────────────────────────────────────┴────────────────┘
```

This diagram is a layout guide, not a pixel-perfect mandate. Use a compact tool rail and contextual drawer (or combined left panel); a flexible central workspace; and a collapsible right inspector/layer panel. Give the preview most available width. Use bounded independent scrolling for tool contents and layers, not an enormous whole-page scroll. Set appropriate flex/grid min-size and overflow rules so panels don't enlarge the canvas beyond the viewport. Avoid blank regions caused by one exceptionally tall column. Provide sensible minimum canvas dimensions; allow page scrolling on small screens when needed.

- Default to **3D Preview**; offer **2D Layout** and, on sufficiently wide screens, optional split view. Preserve selection, design and camera state while toggling. The 2D workspace should default to a named clothing part or an understandable view; full atlas, guides and template metadata belong in the professional/advanced workspace. Maintain live synchronization.
- Provide a compact header with editable name, honest save status, undo/redo, Save draft and Review/Submit. Put New design, import/export editable package, export clean PNG, technical diagnostics and other secondary actions under a More menu or appropriate tool. Protect unsaved edits when leaving or creating a new design. Export and import must remain discoverable in advanced tools.
- Avoid duplicate fit/sex controls; keep one authoritative selector connected to the same state as renderer, templates and review. Correct active navigation and header overlap. Reuse or collapse existing navigation appropriately; keep a clear exit route.
- Use clean readable labels, consistent controls, visible focus, adequate spacing, thumbnail-based uploads and short file names. Keep storage keys internal. Prefer a neutral studio background and sufficient contrast with light and dark garments.
- Avoid a giant persistent help paragraph or a floating help button covering primary actions. Use brief inline hints and accessible help panels.

## 6. Garment viewer and direct manipulation

- Start with straight-on front camera at an appropriate garment-centered framing (upper body for shirts, lower body for pants, full outfit where appropriate). Preserve user camera when texture/layers update. Refit only on intentional garment change, relevant fit/size changes if needed, or Reset view.
- Offer clearly labeled Front, Back, Side, Rotate, Reset view, zoom and Show mannequin; avoid overlapping overlays and controls. Use the actual existing renderer, not an image replacement. Ensure fit/size changes update the actual compatible garment.
- In normal view, dragging empty space or orbit gestures rotates the model. When adding or selecting artwork, offer an explicit **Place on clothing** interaction. Use actual garment raycast hits and UV mapping, not flat image planes. Show clear placement feedback, distinguish orbit from placement, and restore orbit after placing or canceling. Do not place artwork on the mannequin or excluded geometry. Support click/tap placement, escape/cancel and 2D drag/resize fallback.
- Provide visible selection outline and resize/rotate handles in 2D; in 3D provide on-surface dragging where supported and use inspector controls/2D editing for resizing when 3D handles are not reliable. Selection guides must not appear in final output. Don't implement misleading seam-crossing placement; retain current panel clipping and explain limits or implement and verify genuine seam-aware projection.
- Default uploaded logos to a reasonable chest preset such as wearer-left chest, approximately 8 cm wide with aspect ratio preserved, constrained by actual panel bounds. Make panel artwork fill/contain options separate from logo sizing. Do not enlarge every upload to an entire panel. Keep physical dimensions approximate until calibrated; display a clear sizing notice and retain actual calibration metadata.

## 7. Beginner tool panels

### Logos and uploads

Use clear drag-and-drop targets with a **Browse files** button, accepted formats and concise limits based on actual validators. Show progress, success, failure and retry states. Display thumbnail, readable original name or editable friendly name, and actions such as **Add to clothing**, **Crop**, **Remove background** (if implemented), and **Delete** where permitted. Keep original assets and prevent deletion of referenced sources without a safe workflow. Distinguish a base design upload from a logo upload.

After uploading a logo, show a small preparation dialog if it needs cropping, or allow **Use as is**. Do not require crop for transparent artwork. Offer **Keep original**, **Circle**, **Square**, and **Rectangle** with a transparency checkerboard, pan, zoom, rotation and preview. Circle crops must make outside pixels transparent; square/rectangle crops do not imply removal of an interior background. Keep original images and crop/mask parameters so changes are reversible. Preserve existing auto/manual background removal tools, if present; if absent, implement a safe practical method as required by the prior spec or clearly identify the blocker. Do not fake AI removal. Show exactly this or equivalent concise text in the crop dialog:

> For simple round or square logos, use the crop tool. If your logo has detailed or irregular edges, we recommend uploading a transparent PNG for the best results.

Accept ordinary supported PNG/JPEG/WebP images, including opaque backgrounds. SVG only if safely validated/sanitized and supported by the existing pipeline. Never silently remove intentional white details. Show before/after and undo when removing backgrounds.

### Text and numbers

Use friendly fields for content, font, color, size, alignment and rotation; distinguish names from numbers where the existing order workflow uses personalization. Add directly to the selected clothing part with sensible defaults. Preserve font fidelity and existing licensing constraints.

### Graphics and color

Keep existing shapes and graphics accessible. Provide a simple palette and selected garment part picker. Avoid redundant controls. Every tool should have useful empty states and explanatory labels.

## 8. Contextual inspector and layers

When nothing is selected, show clothing settings and a concise tip such as **Add a logo or choose a color to get started**. When an object is selected, show only its relevant properties:

- Friendly name and thumbnail, **Clothing part**, **Placement** presets (wearer-relative left/right chest, center, back, sleeves as supported), **Size** (width/height in cm, rounded display, aspect ratio locked by default), **Rotate** (slider/input in degrees), **Opacity** (0–100%), and quick **Center**, **Duplicate**, **Delete** actions. Use semantic labels and units rather than raw field names. Respect actual geometry and panel bounds; if a logo is too large, offer **Fit inside clothing part** instead of only showing an error.
- Hide normalized X/Y, UV IDs, four-corner correction, raw transforms, explicit mirroring, detailed image fit options, composition timings, grid/guide toggles and other diagnostics under **Advanced** where appropriate. Keep precise editing available; rounding displayed values must not quantize or corrupt stored data.
- Layers view: thumbnails and friendly names, selected state, visibility, locking, reorder/bring forward/send backward, duplicate and delete. Provide keyboard alternatives to dragging. Treat base artwork separately from overlays and preserve all existing layer semantics.
- Do not allow invalid numeric input, NaN, negative dimensions, unexpected aspect-ratio changes or silent clipping. Use constrained controls and actionable messages. Warn about effective source-image PPI based on cropped usable pixels and intended physical dimensions; use beginner language such as **This image may look blurry at this size. Try a smaller size or a sharper image.** Keep detailed PPI under advanced/review. Shop-specific print quality rules take precedence.

## 9. Responsive and accessible behavior

At desktop widths, show canvas with side panels; at tablet widths, use a collapsible inspector; on phone, show the preview first with bottom tool tabs and an accessible sheet/drawer for properties and layers. Offer 2D/3D switching without horizontal scrolling. Avoid forcing desktop four-column layouts on touch devices. Use meaningful names, visible focus, accessible form labels, keyboard navigation, status announcements for upload/save/errors, focus restoration from dialogs, and sufficiently large touch targets (aim for 44 CSS px). No color-only selection or status. Avoid disabling native page zoom. Respect reduced motion preferences and guard WebGL-unavailable/device-loss cases with existing fallback or helpful status.

## 10. Preserve integration, security and correctness

- Keep current Next.js/React/TypeScript, Supabase, asset registry, GLB models, compositor and ordering/admin workflows. Reuse existing component library/styles. Prefer refactoring presentation and introducing small focused components rather than rewriting rendering or storage.
- Preserve Mode A/B/C internal compatibility, template versions, original uploads, existing drafts, layer data, masks, transforms, text, pattern settings, export/import, review state, authorization and RLS. Existing historical records and designs must still load. If schema changes are unavoidable, use additive, backward-compatible migrations and test them; do not reset real data.
- Maintain permission checks, storage policies, input validation, supported MIME types, safe image decoding and upload limits. Do not expose private asset URLs or internal identifiers in UI unnecessarily. Do not submit customer uploads to new external processing services without authorized configuration and consent where applicable.
- Add honest dirty/saving/saved/error state; use existing autosave or implement safe debounced draft persistence if feasible with existing APIs. Handle races, unmount and error states; do not label unsaved local work as saved. Keep explicit save and navigation safeguards.
- Use existing preview/export resolution policy; avoid recomposing maximum-resolution atlases on every pointer move. Throttle interactive updates, clean up resources, preserve texture orientation/color handling, and verify exported texture excludes guides, outlines and handles. No unnecessary GLB reload on layer edits.
- Do not weaken review gates or create actual orders during automated tests. Use test accounts/fixtures in authorized local or test environments.

## 11. Implementation sequence and acceptance tests

First inspect current implementation and document key files and known constraints. Then revise navigation/shell, starting choices, contextual tools, preview interaction, logo workflow, inspector and responsive behavior. Preserve behavior with incremental tests rather than wholesale replacement.

Run the project's actual lint, typecheck, relevant unit/integration/security tests, production build and Playwright/E2E tests where configured. Test at least the following scenarios with real representative garment assets and fixtures:

1. A new beginner can start from a plain garment, upload a regular JPEG logo, circular crop it, place it on the chest at a sensible size, change color, add text and save/submit for review without opening Advanced or seeing raw coordinates. Test transparent PNG and irregular logo guidance separately.
2. Template workflow: download correct template, upload compatible artwork, preview all surfaces, reject incompatible template/version where determinable, export clean PNG and reopen draft.
3. Clothing images: upload front and back, map correctly, show missing surface warnings, import an existing AI draft and refine it.
4. Pattern workflow: apply repeat to all intended panels, adjust scale/rotation, retain independent logo overlays; switch base methods intentionally and verify no unintended stale base layer persists.
5. Manipulation: click/tap/drag placement, correct wearer-relative presets, safe clipping, resizing with locked ratio, layer order, visibility, lock, undo/redo, delete, cancel and keyboard alternatives.
6. Switch compatible male/female and size variants; preserve artwork, camera stability and correct physical-size semantics. Warn before incompatible template changes. Test at least one different garment family if supported.
7. Save/reopen, import/export, review submission, existing historical draft compatibility, authorization failures, failed upload/save and unsaved navigation. Verify no loss of original artwork or editable data.
8. Check layouts at 1440×900, 1280×720, tablet 768×1024 and mobile 390×844 (or close equivalents). No overlapped header, hidden primary action, clipped panels, unintended horizontal scroll or excessive blank space. Test keyboard and touch interactions. Capture before/after screenshots of entry, editor, logo crop, 2D view, advanced panel and review, including mobile.
9. Verify actual 3D rendering and clean PNG with visible full-coverage pattern, logo and text. Use representative quality artwork instead of a distorted sample photo for final presentation. Do not misrepresent provisional dimensions or output quality.

Acceptance goal: a first-time user can reach a visible customized garment with a logo in roughly three to five meaningful actions after choosing clothing, excluding optional crop refinements and file selection details. This is a usability target, not a claim of tested user timing. A working build alone is not acceptance. Use actual browser interaction and screenshots; do not invent usability test participants or results.

## 12. Final delivery

Implement the changes in the repository. Report changed files, design decisions, preserved features, real test results, screenshots and remaining issues. Clearly differentiate working functionality from limitations, including panel clipping, physical-size calibration, unsupported input formats and missing background removal capabilities if applicable. Do not stop at a design plan or leave placeholder controls. Do not claim tests were run if they were not. Keep the interface simple by default, powerful when needed, and consistent with the existing Salapang Tailors experience.
