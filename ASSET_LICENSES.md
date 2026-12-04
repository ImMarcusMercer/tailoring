# Asset provenance and licensing

The studio reuses existing user-supplied mannequins; it downloads no new third-party model or logo assets. No license evidence accompanied the original GLBs. Their technical suitability is verified separately from redistribution rights. Commercial redistribution of those base meshes remains blocked pending the shop's license/provenance confirmation. No CC0 claim is made.

| Asset | Source/version | SHA-256 | License/attribution status |
| --- | --- | --- | --- |
| models/female-base-mesh-base_female.glb | User-supplied repository asset; external source/version not independently documented | 7e45ef5ef58d4e6a3aa17ef4078cb5ffb02c3964cef67c393973a6d4c0a8cbf8 | Commercial redistribution rights unverified; shop must supply license/provenance |
| models/male-base-mesh-base_male.glb | User-supplied repository asset; external source/version not independently documented | 86c7cdfa989924b45e2e5110c131a4a4e6251ceb4e71246be68e468f3a32ca86 | Commercial redistribution rights unverified; shop must supply license/provenance |

Procedural garment meshes, cotton normal textures, UV guides, masks and deterministic build scripts were authored in this workspace for this project. They contain no downloaded garment geometry. See `public/assets/3d/v2/manifest.json` and `public/assets/3d/studio/registry.json` for every variant hash and size. The source body license also applies to derived graded bodies; procedural authorship does not clear the source body license.

The additional sleeveless jerseys and shorts have the same procedural provenance.
Their hashes and fit-validation records are in
`public/assets/3d/additions/manifest.json`; no downloaded garment meshes or artwork
from the supplied reference image are embedded in these assets.

The thirteen dress styles in `public/assets/3d/dresses/` are also procedural
workspace-authored garments. They reuse the existing sewn-panel construction
helpers and grading measurements, with explicit silhouette, neckline, sleeve,
length and construction configurations. No downloaded dress mesh or external
fashion artwork is included. Their hashes and fit checks are in `manifest.json`;
the source mannequin licensing limitation above remains unchanged.

The premade shape paths, fabric repeat motifs and editable layouts in
`lib/studio-artwork.ts` were authored in this workspace. Pattern PNGs are generated
locally from those paths. They contain no third-party logos or downloaded artwork.

The AI botanical fixture is retained from the earlier built-in image-generation run. It is a test fixture, not a third-party brand asset or evidence of a working Cloudflare subscription. The retail Oxford reference is credited in the garment-quality report and is not shipped in the public garment library.

Studio QA emblem, star crest and repeat tile images were drawn locally with Pillow for tests. Customer-provided art remains customer-provided: the studio does not grant rights to uploaded marks. Logo processing preserves their pixels and originals.

Editor boundary PNGs under each template's `boundaries/` directory are generated
locally from the corresponding shipped garment's UV triangles by
`scripts/generate-studio-panel-outlines.py`. They add no external artwork or
model assets and inherit the provenance of those existing garment assets.

New text layers use unmodified Noto Sans from the official Google Fonts ofl/notosans directory under SIL OFL 1.1. The bundled font and license are in public/fonts/. Hash and byte size: artifacts/design-studio/font-provenance.json. Historical Arial metadata remains supported.

Runtime: React (MIT), Three.js (MIT), React Three Fiber/Drei (MIT), Zod (MIT), Next.js (MIT), Sharp 0.35.6 (Apache-2.0, with native dependency notices under its installed distribution), Supabase JS (MIT). The community MCP add-on/tooling is separate authoring software; its licensing does not assign rights to imported model assets. It is not embedded in the browser application.
