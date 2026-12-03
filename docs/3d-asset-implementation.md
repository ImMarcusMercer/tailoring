# Garment preview implementation

The active replacement library is versioned under `public/assets/3d/v2/`.
The original primitive garments under `public/assets/3d/glb/` remain archived at their existing URLs for historical references.

## Geometry and bodies

The original male and female GLBs in `models/` and their served copies in
`public/assets/3d/models/` remain unchanged. The release bakes their supplied pose into static preview meshes, normalizes the tiny source floor offset, and exports separate body files for each sex and size. It preserves source height and pose; regional torso, shoulder and limb grading changes independently instead of uniformly scaling the entire model.

Sizing is provisional, as authorized by the user. The editable parameters are
`scripts/blender/provisional-size-chart.json`. The supplied M bodies are the baselines, and the chart targets 4 cm circumference increments, 1.2 cm shoulder-width increments, and independent limb girth changes. Per-variant records include both targets and measured results; these preview blocks are not a shop-approved sizing or manufacturing chart.

The regional morph blends torso and arm adjustments using the original
mannequin's skin weights. This avoids a hard grading boundary at the underarm;
the initial XXL rejection exposed that boundary, and the corrected male and
female XXL Oxford checks both passed before continuing the range rebuild.

The panel generator constructs front/back blocks, shaped armscyes, sleeve-cap loops, tapered sleeves, collar stand/fall or neckline binding, plackets and cuffs as applicable. Garment-specific blocks cover Oxford, polo, T-shirt, sports jersey, tailored blazer, four-panel trousers and A-line dress. The original cube/cylinder garment meshes are not used by the v2 renderer.

Explicit sewing pairs join corresponding edges. Offline cloth relaxation uses gravity, mannequin collision, self-collision and supported neck/waist regions. The resulting meshes are baked before export. These are prejoined seams with cloth relaxation, not a claim of simulated flat-pattern sewing assembly. Surface refinement follows panel construction; it is not subdivision of the old primitive garments. Post-drape checks test face centres as well as vertices against the body and reject invalid topology.

## Artwork and rendering

`lib/garment-atlas-layout.json` is the shared UV contract for Blender fixtures and the browser canvas compositor. Front, back, sleeves, collar, cuffs and waistband have named atlas regions. UV loop overrides preserve shared geometry at island seams.

The preview offers Fabric pattern, Front/back graphic and Reference only modes.
Patterns fill the actual fabric surface. Logos and lettering retain their aspect ratio in front/back UV regions. Reference mode keeps a shaded garment image out of the fabric atlas. The existing jersey image is a rendered garment reference and cannot recover a complete, undistorted production print.

The cotton normal map is independent of customer artwork. Fabric uses roughness 0.88, metalness zero, subtle sheen and sub-millimetre thickness. glTF normal textures use non-color data; artwork atlases use sRGB, mipmap filtering and bounded anisotropy.

`Garment3D` selects category, sex and size files through `lib/garment-assets.ts`.
Bodies and garments are independent assets. New templates do not use runtime uniform size scaling, rectangular print planes or projected decals. Uploaded historical/custom GLBs retain their original geometry and legacy artwork behavior.

The shared component is used by catalog inspection, design editors and order-related design selection. It provides front/back/side controls, rotation, sex selection and garment-focused bounds fitting. Cached source materials/meshes are not mutated; per-preview material and atlas resources are disposed.

An explicit preview sex choice is passed to catalog or custom checkout and
prefills newly added item cards. Every card remains independently editable.
Without an explicit choice, checkout retains its existing unisex default.

The canvas uses demand rendering while idle. Artwork changes explicitly request
a frame, and the installed OrbitControls integration requests frames during
dragging, damping and automatic rotation.

## Evidence and regeneration

See `scripts/blender/README.md` for reproducible commands.
Editable source files, measured checks, before screenshots, after screenshots,
five-condition/nine-view renders and contact sheets are in
`artifacts/garment-quality/`. `index.html` is the local evidence viewer;
`coverage.json` reports actual coverage. The v2 manifest records SHA-256
hashes and validation status.

Oxford M for both sexes is the benchmark and must pass before generating other categories. All 84 variants require their own technical and visual review; exporting a GLB, passing a build or completing a render does not constitute visual acceptance. The report script keeps technical coverage separate from manual visual acceptance.

Blender 4.2.3 is used locally. Live Blender MCP was connected for inspection and diagnosis; headless Blender performs reproducible batch builds. GPU-heavy Blender renders are run sequentially.

The AI fixture uses the built-in image generator and is passed through the actual editor/catalog workflow. The application's separate Cloudflare generation service was not configured in this environment. The published artwork lookup returned HTTP 401, so no claim is made that protected customer production artwork was recovered or validated.

The AI request workflow preserves its existing garment-reference output and
adds an explicit fabric-pattern draft option. The latter requests flat,
repeatable artwork, previews it on the selected garment, and provides a download
for the catalog editor. Oversized generated images are prepared as an image
within the editor's 750 KB limit, while the original remains downloadable.
It does not publish a design automatically. Prompt
contract tests distinguish the two modes; live Cloudflare service validation
still requires its server configuration.
