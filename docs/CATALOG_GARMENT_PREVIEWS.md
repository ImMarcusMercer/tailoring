# Finished garment catalog previews

Catalog cards default to **2D cutout**. The View selector beside Search designs
switches them to **3D model** thumbnails. These are generated from the actual
garment mesh and mapped artwork, including published Studio atlas variants;
production UV sheets are never displayed as card images.

The 2D cutout is a front, orthographic rendering with the mannequin hidden.
It retains the finished garment's construction and shading. The 3D thumbnail
includes the mannequin. Open a card for the interactive model, size selection,
ratings and ordering controls.

More details defaults to the interactive 3D preview. Its View selector sits
beside Lower and switches to a 2D cutout. Sex, size, artwork placement and the
selected lower garment survive view changes. Front/Back work in 2D; orbit,
Side and Rotate are available in 3D. The Studio workspace view controls remain
independent.

Visible cards render one at a time and then release their WebGL renderer.
An in-memory cache holds up to 80 PNG captures, keyed by view and design assets,
so a grid does not retain a live WebGL context for every card. Offscreen cards
wait until near the viewport. Failed previews offer opening details to retry.
WebGL is required to generate both styles; raw atlases are deliberately not
used as fallback thumbnails. Custom uploaded models retain their authored
contents, including any body geometry embedded within the uploaded file.

**Use this Design** is available to all signed-in roles, including customers,
as before. It opens a private customization copy. This revision does not alter
catalog management, publication permissions, RLS, records or historical orders.

## Validation and screenshots

`tests/catalog-previews.spec.ts` covers desktop (1440px), phone (390px), rendered
PNG captures, releasing card canvases, 2D/3D changes, preserving sex/lower choices,
size/sex order links, overflow, and a published Sleeveless Jersey atlas.

- [Desktop cutout](../artifacts/catalog-previews/cutout-1440.png)
- [Desktop 3D thumbnail](../artifacts/catalog-previews/model-1440.png)
- [Phone cutout](../artifacts/catalog-previews/cutout-390.png)
- [Phone detail view](../artifacts/catalog-previews/detail-cutout-390.png)
- [Focused preview and ordering regression log](../artifacts/catalog-preview-regression.log)
- [TypeScript](../artifacts/catalog-preview-types.log)
- [ESLint](../artifacts/catalog-previews-lint.log)

Screenshots and logs are local QA artifacts ignored by Git. Validation uses
Chrome with software WebGL; physical phone GPU performance remains unverified.

Results: **15 preview/ordering regression checks passed**; **4 focused catalog
checks passed** after the final shared-asset cache correction. TypeScript and
ESLint passed. See the [production build log](../artifacts/catalog-preview-build.log).
