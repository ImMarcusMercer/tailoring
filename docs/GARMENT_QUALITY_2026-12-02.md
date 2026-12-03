# Garment preview remediation — December 2, 2026

The replacement library covers seven garment categories, male/female previews,
and XS, S, M, L, XL and XXL: 84 garment assets and 12 separately loaded body
assets. The app uses the requested category, sex and size directly. Original
mannequins, historical garment URLs and historical uploaded models remain
available. These assets are provisional visualization blocks, not manufacturing
patterns or a shop-approved guarantee of fit.

The local evidence viewer is [artifacts/garment-quality/index.html](../artifacts/garment-quality/index.html).
It links actual nine-view renders under five material conditions, editable
sources, measurements, collision/topology checks and before comparisons.
Visual reviews are recorded against the exact GLB SHA-256, separately from
successful export and technical checks. A rebuild invalidates the old review.

## Construction and fit

The original posed meshes were imported and measured in Blender. Male M height
is approximately 1.785 m; female M is approximately 1.592 m. The measured male
M chest/waist/hip are approximately 94.6/80.7/98.6 cm; female M bust/waist/hip
are approximately 84.4/79.8/92.9 cm. These measurements describe the supplied
meshes, not an anthropometric standard. GLBs export in metres, Y up, facing +Z,
with the feet normalized to the floor.

The user authorized a default chart until the shop supplies its own. The
[provisional chart](../scripts/blender/provisional-size-chart.json) uses each
source M body and changes chest, waist and hip by 4 cm per size, shoulder joint
width by 1.2 cm per size, and limb girth by 3.2% per size. Height stays fixed.
The source skin weights blend torso and arm grading to avoid underarm folds
from a hard regional boundary. XS/S shoulder direction has an explicit
regression check; smaller sizes must narrow the shoulder landmarks.

The Oxford male/female M benchmark was constructed and inspected before the
method was extended to the range. Front and back panels have shaped shoulders,
armholes and waist/hip envelopes. Sleeves are tapered lofted panels aligned to
the supplied arm pose. Corresponding sewing edges are explicitly joined.
Collars have a stand and a folded fall; cuffs, plackets, buttons and thin curved
hems are separate garment details attached to the actual clothing surface.
The replacement garments are not assembled torso boxes or sleeve cylinders.

| Category | Construction specific to the garment |
| --- | --- |
| Dress Shirt / Classic Oxford | Long tapered sleeves, fold-down collar, full button placket, cuffs, curved shirt hem. |
| Polo | Short sleeves, fold-down collar and short placket. |
| T-Shirt | Short sleeves and narrow rounded neck binding. |
| Jersey | Sport neckline/binding, short sleeves and full fabric artwork coverage. |
| Blazer | Drafted V opening, notch-lapel panels, rear collar, welt pockets, long sleeves and cuff details. Straight-cut styling remains subject to shop approval. |
| Pants | Four joined leg panels, inseams/outseams, centre rise, tapered cropped legs, waistband, fly and belt loops. Back-panel ease was reduced after the side-view review. |
| Dress | Sleeveless armholes, narrow neckline binding and an A-line skirt with shaped waist/hip transitions. |

Cloth relaxation runs offline for 16 frames with gravity, body collision,
self-collision and supported attachment regions. The seams are prejoined
before relaxation; this is **not** a claim that detached flat patterns were
assembled with active sewing springs. Simulation is baked, followed by local
collision correction, seam/degenerate cleanup and thin fabric thickness. No
real-time cloth solver runs in the browser. Sources and scripts retain the
editable drafting and repeatable build process.

Technical checks sample main-panel vertices and face centres against the
mannequin and reject inside samples, non-finite coordinates, zero-area faces,
loose edges or branching edges. These checks complement visual inspection;
they do not prove that every accessory face or every possible camera angle is
defect-free.

## Artwork, materials and renderer

The shared [atlas layout](../lib/garment-atlas-layout.json) has explicit front,
back, sleeve, collar, cuff and waistband regions. Back-panel and trouser-leg
UVs read outward; tests examine actual exported binary UV/position accessors.
Shoulder bridge UVs stay in the sleeve-cap fabric region rather than spanning
unrelated atlas islands. Artwork is composited onto real garment materials.
The versioned templates contain no legacy rectangular print planes.

Fabric pattern mode repeats a design across the fabric regions. Front/back
graphic mode preserves logo/lettering aspect ratio within the corresponding
torso panels. Reference-only mode displays neutral fabric when the supplied
image is a shaded photo/mockup. Historical user-supplied GLBs retain their
original geometry and legacy artwork mapping.

Fabric uses zero metalness, high roughness, subtle separate cotton normal
maps, sheen and sub-millimetre thickness. Reusable normal maps are independent
of customer color artwork. The browser uses correct color-space handling,
filtered atlas textures, soft studio lights, garment-focused framing and
front/back/side/continuous-rotation controls. Male/female selection works in
the catalog, editor and private AI review. Explicit sex selection passes to
the initial order card and new quantity cards, which remain independently
editable. The controls occupy a toolbar above the canvas so that they cannot
cover the neckline. Idle previews render on demand; rotation requests frames.
Owned materials/atlases and replaced upload preview URLs are cleaned up.

## Validation evidence and limitations

For every variant the render contract is nine views: front, back, left, right,
front three-quarter, back three-quarter, neckline, shoulder/armpit and
cuffs/hem. Pants use waistband, rise and leg-hem close-ups for inapplicable
shirt features. Each set includes plain fabric, checker, full pattern,
jersey-reference swatch and the generated AI textile. Individual inspection
renders are 384 × 384; contact sheets link all 45 images for a variant.

The Oxford reference comparison used the collar, placket, shoulder slope,
cuff and curved-hem construction in the
[Brooks Brothers men's Oxford](https://www.brooksbrothers.com/american-made-oxford-cloth-button-down-dress-shirt/ME04455.html)
and [women's Oxford](https://www.brooksbrothers.com/classic-fit-cotton-oxford-shirt/WV01162.html).
The retained retail reference image is credited reference material, not an
image of this implementation. These procedural garments approximate retail
construction; fabric drape, category styling and fit still need shop sign-off.

Six original Oxford browser screenshots are retained in
[before/](../artifacts/garment-quality/before/). The full-range three-view
comparisons in [before-replay/](../artifacts/garment-quality/before-replay/)
are newly rendered replays of the archived preview fitting code, original M
garments and former uniform size factors. They are explicitly labelled
replays, not historical browser captures. Actual integrated after screenshots
are in [browser-after/](../artifacts/garment-quality/browser-after/).

The user requested the existing jersey image. The available file is a shaded
3D garment render, so it cannot faithfully supply flat all-over artwork.
It was tested in reference-only mode and used only for a fabric-color swatch
in the batch evidence. A read-only published-artwork lookup returned HTTP
401; no protected production artwork was recovered. Therefore **existing
customer production-design validation remains unfulfilled**. The swatch does
not count as that acceptance case.

The AI fixture is an actual built-in image-generation result: navy/teal
botanical sprigs and coral diagonal accents on ivory, requested as flat
seamless artwork without clothing, people, logos or baked shadows. The
original 1254 × 1254 PNG is preserved in
[ai-textile-source.png](../artifacts/garment-quality/fixtures/ai-textile-source.png).
The editor-ready WebP was uploaded through the editor, saved to the catalog,
viewed from multiple sides and selected for an order. A separate browser case
mocks the generation endpoint using that genuine PNG and verifies native
WebP preparation below the existing 750 KB upload limit, private preview and
downloads of the prepared image and original. **Live Cloudflare generation
is unconfigured and has not passed an end-to-end service test.**

The UI and domain audit is documented separately in
[SYSTEM_AUDIT_2026-12-01.md](SYSTEM_AUDIT_2026-12-01.md), including hosted
Auth/Storage, calendar-date, pagination and deployment limitations. No hosted
database migration, deployment, commit or push was performed for this work.
The local checkout migration still needs deployment to an existing database.

## Final coverage

All 84 variants have passing technical checks, complete nonblank 384 px
render sets and explicitly recorded image inspections against their final
asset hashes. This is provisional preview review by the coding agent; it
does not replace shop fit/styling approval or the unavailable production
customer-artwork acceptance case.

| Check | Result |
| --- | --- |
| Garment GLBs / graded body GLBs | 84 / 12 |
| Nine-view, five-condition render sets | 84; 3,780 actual inspection images |
| Before comparison replays | 84 � 3 views; 252 images |
| Editable Blender sources | 86: 84 variants and 2 Oxford benchmarks |
| Unit, database, domain and static checks | 29 passed after final geometry rebuild |
| Full browser suite | 33 passed |
| Preview and UI/UX follow-up after toolbar change | 16 passed |
| Type checking, ESLint, optimized production build | Passed |
| Whitespace diff check | Passed |

Browser workflows use the local demo workspace and installed Chrome with
software WebGL. They do not establish hosted Auth/Storage or live payment
service behavior. The full browser suite preceded the final XS/S and seat
geometry correction; the corrected final binary assets then passed the
29-check suite and all per-variant technical/render/visual checks. No UI
code changed after the 16-test follow-up and final production build.

Each row below links its 45-image sheet and editable source. All rows share
the provisional chart, reference-only jersey and unconfigured Cloudflare
limitations described above. Pattern seams can change motif direction at
sewn panel boundaries; this is not a print-registration manufacturing tool.

| Garment | Sex | Size | Technical | Image inspection | Renders | Before replay | Editable source |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Blazer | female | XS | Pass | [Inspected](../artifacts/garment-quality/contacts/blazer_female_XS.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/blazer_female_XS/front.jpg) | [.blend](../artifacts/garment-quality/sources/blazer_female_XS.blend) |
| Blazer | female | S | Pass | [Inspected](../artifacts/garment-quality/contacts/blazer_female_S.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/blazer_female_S/front.jpg) | [.blend](../artifacts/garment-quality/sources/blazer_female_S.blend) |
| Blazer | female | M | Pass | [Inspected](../artifacts/garment-quality/contacts/blazer_female_M.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/blazer_female_M/front.jpg) | [.blend](../artifacts/garment-quality/sources/blazer_female_M.blend) |
| Blazer | female | L | Pass | [Inspected](../artifacts/garment-quality/contacts/blazer_female_L.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/blazer_female_L/front.jpg) | [.blend](../artifacts/garment-quality/sources/blazer_female_L.blend) |
| Blazer | female | XL | Pass | [Inspected](../artifacts/garment-quality/contacts/blazer_female_XL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/blazer_female_XL/front.jpg) | [.blend](../artifacts/garment-quality/sources/blazer_female_XL.blend) |
| Blazer | female | XXL | Pass | [Inspected](../artifacts/garment-quality/contacts/blazer_female_XXL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/blazer_female_XXL/front.jpg) | [.blend](../artifacts/garment-quality/sources/blazer_female_XXL.blend) |
| Blazer | male | XS | Pass | [Inspected](../artifacts/garment-quality/contacts/blazer_male_XS.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/blazer_male_XS/front.jpg) | [.blend](../artifacts/garment-quality/sources/blazer_male_XS.blend) |
| Blazer | male | S | Pass | [Inspected](../artifacts/garment-quality/contacts/blazer_male_S.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/blazer_male_S/front.jpg) | [.blend](../artifacts/garment-quality/sources/blazer_male_S.blend) |
| Blazer | male | M | Pass | [Inspected](../artifacts/garment-quality/contacts/blazer_male_M.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/blazer_male_M/front.jpg) | [.blend](../artifacts/garment-quality/sources/blazer_male_M.blend) |
| Blazer | male | L | Pass | [Inspected](../artifacts/garment-quality/contacts/blazer_male_L.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/blazer_male_L/front.jpg) | [.blend](../artifacts/garment-quality/sources/blazer_male_L.blend) |
| Blazer | male | XL | Pass | [Inspected](../artifacts/garment-quality/contacts/blazer_male_XL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/blazer_male_XL/front.jpg) | [.blend](../artifacts/garment-quality/sources/blazer_male_XL.blend) |
| Blazer | male | XXL | Pass | [Inspected](../artifacts/garment-quality/contacts/blazer_male_XXL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/blazer_male_XXL/front.jpg) | [.blend](../artifacts/garment-quality/sources/blazer_male_XXL.blend) |
| Dress | female | XS | Pass | [Inspected](../artifacts/garment-quality/contacts/dress_female_XS.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/dress_female_XS/front.jpg) | [.blend](../artifacts/garment-quality/sources/dress_female_XS.blend) |
| Dress | female | S | Pass | [Inspected](../artifacts/garment-quality/contacts/dress_female_S.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/dress_female_S/front.jpg) | [.blend](../artifacts/garment-quality/sources/dress_female_S.blend) |
| Dress | female | M | Pass | [Inspected](../artifacts/garment-quality/contacts/dress_female_M.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/dress_female_M/front.jpg) | [.blend](../artifacts/garment-quality/sources/dress_female_M.blend) |
| Dress | female | L | Pass | [Inspected](../artifacts/garment-quality/contacts/dress_female_L.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/dress_female_L/front.jpg) | [.blend](../artifacts/garment-quality/sources/dress_female_L.blend) |
| Dress | female | XL | Pass | [Inspected](../artifacts/garment-quality/contacts/dress_female_XL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/dress_female_XL/front.jpg) | [.blend](../artifacts/garment-quality/sources/dress_female_XL.blend) |
| Dress | female | XXL | Pass | [Inspected](../artifacts/garment-quality/contacts/dress_female_XXL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/dress_female_XXL/front.jpg) | [.blend](../artifacts/garment-quality/sources/dress_female_XXL.blend) |
| Dress | male | XS | Pass | [Inspected](../artifacts/garment-quality/contacts/dress_male_XS.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/dress_male_XS/front.jpg) | [.blend](../artifacts/garment-quality/sources/dress_male_XS.blend) |
| Dress | male | S | Pass | [Inspected](../artifacts/garment-quality/contacts/dress_male_S.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/dress_male_S/front.jpg) | [.blend](../artifacts/garment-quality/sources/dress_male_S.blend) |
| Dress | male | M | Pass | [Inspected](../artifacts/garment-quality/contacts/dress_male_M.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/dress_male_M/front.jpg) | [.blend](../artifacts/garment-quality/sources/dress_male_M.blend) |
| Dress | male | L | Pass | [Inspected](../artifacts/garment-quality/contacts/dress_male_L.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/dress_male_L/front.jpg) | [.blend](../artifacts/garment-quality/sources/dress_male_L.blend) |
| Dress | male | XL | Pass | [Inspected](../artifacts/garment-quality/contacts/dress_male_XL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/dress_male_XL/front.jpg) | [.blend](../artifacts/garment-quality/sources/dress_male_XL.blend) |
| Dress | male | XXL | Pass | [Inspected](../artifacts/garment-quality/contacts/dress_male_XXL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/dress_male_XXL/front.jpg) | [.blend](../artifacts/garment-quality/sources/dress_male_XXL.blend) |
| Dress Shirt | female | XS | Pass | [Inspected](../artifacts/garment-quality/contacts/dress-shirt_female_XS.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/dress-shirt_female_XS/front.jpg) | [.blend](../artifacts/garment-quality/sources/dress-shirt_female_XS.blend) |
| Dress Shirt | female | S | Pass | [Inspected](../artifacts/garment-quality/contacts/dress-shirt_female_S.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/dress-shirt_female_S/front.jpg) | [.blend](../artifacts/garment-quality/sources/dress-shirt_female_S.blend) |
| Dress Shirt | female | M | Pass | [Inspected](../artifacts/garment-quality/contacts/dress-shirt_female_M.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/dress-shirt_female_M/front.jpg) | [.blend](../artifacts/garment-quality/sources/dress-shirt_female_M.blend) |
| Dress Shirt | female | L | Pass | [Inspected](../artifacts/garment-quality/contacts/dress-shirt_female_L.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/dress-shirt_female_L/front.jpg) | [.blend](../artifacts/garment-quality/sources/dress-shirt_female_L.blend) |
| Dress Shirt | female | XL | Pass | [Inspected](../artifacts/garment-quality/contacts/dress-shirt_female_XL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/dress-shirt_female_XL/front.jpg) | [.blend](../artifacts/garment-quality/sources/dress-shirt_female_XL.blend) |
| Dress Shirt | female | XXL | Pass | [Inspected](../artifacts/garment-quality/contacts/dress-shirt_female_XXL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/dress-shirt_female_XXL/front.jpg) | [.blend](../artifacts/garment-quality/sources/dress-shirt_female_XXL.blend) |
| Dress Shirt | male | XS | Pass | [Inspected](../artifacts/garment-quality/contacts/dress-shirt_male_XS.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/dress-shirt_male_XS/front.jpg) | [.blend](../artifacts/garment-quality/sources/dress-shirt_male_XS.blend) |
| Dress Shirt | male | S | Pass | [Inspected](../artifacts/garment-quality/contacts/dress-shirt_male_S.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/dress-shirt_male_S/front.jpg) | [.blend](../artifacts/garment-quality/sources/dress-shirt_male_S.blend) |
| Dress Shirt | male | M | Pass | [Inspected](../artifacts/garment-quality/contacts/dress-shirt_male_M.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/dress-shirt_male_M/front.jpg) | [.blend](../artifacts/garment-quality/sources/dress-shirt_male_M.blend) |
| Dress Shirt | male | L | Pass | [Inspected](../artifacts/garment-quality/contacts/dress-shirt_male_L.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/dress-shirt_male_L/front.jpg) | [.blend](../artifacts/garment-quality/sources/dress-shirt_male_L.blend) |
| Dress Shirt | male | XL | Pass | [Inspected](../artifacts/garment-quality/contacts/dress-shirt_male_XL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/dress-shirt_male_XL/front.jpg) | [.blend](../artifacts/garment-quality/sources/dress-shirt_male_XL.blend) |
| Dress Shirt | male | XXL | Pass | [Inspected](../artifacts/garment-quality/contacts/dress-shirt_male_XXL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/dress-shirt_male_XXL/front.jpg) | [.blend](../artifacts/garment-quality/sources/dress-shirt_male_XXL.blend) |
| Jersey | female | XS | Pass | [Inspected](../artifacts/garment-quality/contacts/jersey_female_XS.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/jersey_female_XS/front.jpg) | [.blend](../artifacts/garment-quality/sources/jersey_female_XS.blend) |
| Jersey | female | S | Pass | [Inspected](../artifacts/garment-quality/contacts/jersey_female_S.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/jersey_female_S/front.jpg) | [.blend](../artifacts/garment-quality/sources/jersey_female_S.blend) |
| Jersey | female | M | Pass | [Inspected](../artifacts/garment-quality/contacts/jersey_female_M.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/jersey_female_M/front.jpg) | [.blend](../artifacts/garment-quality/sources/jersey_female_M.blend) |
| Jersey | female | L | Pass | [Inspected](../artifacts/garment-quality/contacts/jersey_female_L.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/jersey_female_L/front.jpg) | [.blend](../artifacts/garment-quality/sources/jersey_female_L.blend) |
| Jersey | female | XL | Pass | [Inspected](../artifacts/garment-quality/contacts/jersey_female_XL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/jersey_female_XL/front.jpg) | [.blend](../artifacts/garment-quality/sources/jersey_female_XL.blend) |
| Jersey | female | XXL | Pass | [Inspected](../artifacts/garment-quality/contacts/jersey_female_XXL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/jersey_female_XXL/front.jpg) | [.blend](../artifacts/garment-quality/sources/jersey_female_XXL.blend) |
| Jersey | male | XS | Pass | [Inspected](../artifacts/garment-quality/contacts/jersey_male_XS.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/jersey_male_XS/front.jpg) | [.blend](../artifacts/garment-quality/sources/jersey_male_XS.blend) |
| Jersey | male | S | Pass | [Inspected](../artifacts/garment-quality/contacts/jersey_male_S.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/jersey_male_S/front.jpg) | [.blend](../artifacts/garment-quality/sources/jersey_male_S.blend) |
| Jersey | male | M | Pass | [Inspected](../artifacts/garment-quality/contacts/jersey_male_M.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/jersey_male_M/front.jpg) | [.blend](../artifacts/garment-quality/sources/jersey_male_M.blend) |
| Jersey | male | L | Pass | [Inspected](../artifacts/garment-quality/contacts/jersey_male_L.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/jersey_male_L/front.jpg) | [.blend](../artifacts/garment-quality/sources/jersey_male_L.blend) |
| Jersey | male | XL | Pass | [Inspected](../artifacts/garment-quality/contacts/jersey_male_XL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/jersey_male_XL/front.jpg) | [.blend](../artifacts/garment-quality/sources/jersey_male_XL.blend) |
| Jersey | male | XXL | Pass | [Inspected](../artifacts/garment-quality/contacts/jersey_male_XXL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/jersey_male_XXL/front.jpg) | [.blend](../artifacts/garment-quality/sources/jersey_male_XXL.blend) |
| Pants | female | XS | Pass | [Inspected](../artifacts/garment-quality/contacts/pants_female_XS.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/pants_female_XS/front.jpg) | [.blend](../artifacts/garment-quality/sources/pants_female_XS.blend) |
| Pants | female | S | Pass | [Inspected](../artifacts/garment-quality/contacts/pants_female_S.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/pants_female_S/front.jpg) | [.blend](../artifacts/garment-quality/sources/pants_female_S.blend) |
| Pants | female | M | Pass | [Inspected](../artifacts/garment-quality/contacts/pants_female_M.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/pants_female_M/front.jpg) | [.blend](../artifacts/garment-quality/sources/pants_female_M.blend) |
| Pants | female | L | Pass | [Inspected](../artifacts/garment-quality/contacts/pants_female_L.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/pants_female_L/front.jpg) | [.blend](../artifacts/garment-quality/sources/pants_female_L.blend) |
| Pants | female | XL | Pass | [Inspected](../artifacts/garment-quality/contacts/pants_female_XL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/pants_female_XL/front.jpg) | [.blend](../artifacts/garment-quality/sources/pants_female_XL.blend) |
| Pants | female | XXL | Pass | [Inspected](../artifacts/garment-quality/contacts/pants_female_XXL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/pants_female_XXL/front.jpg) | [.blend](../artifacts/garment-quality/sources/pants_female_XXL.blend) |
| Pants | male | XS | Pass | [Inspected](../artifacts/garment-quality/contacts/pants_male_XS.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/pants_male_XS/front.jpg) | [.blend](../artifacts/garment-quality/sources/pants_male_XS.blend) |
| Pants | male | S | Pass | [Inspected](../artifacts/garment-quality/contacts/pants_male_S.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/pants_male_S/front.jpg) | [.blend](../artifacts/garment-quality/sources/pants_male_S.blend) |
| Pants | male | M | Pass | [Inspected](../artifacts/garment-quality/contacts/pants_male_M.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/pants_male_M/front.jpg) | [.blend](../artifacts/garment-quality/sources/pants_male_M.blend) |
| Pants | male | L | Pass | [Inspected](../artifacts/garment-quality/contacts/pants_male_L.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/pants_male_L/front.jpg) | [.blend](../artifacts/garment-quality/sources/pants_male_L.blend) |
| Pants | male | XL | Pass | [Inspected](../artifacts/garment-quality/contacts/pants_male_XL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/pants_male_XL/front.jpg) | [.blend](../artifacts/garment-quality/sources/pants_male_XL.blend) |
| Pants | male | XXL | Pass | [Inspected](../artifacts/garment-quality/contacts/pants_male_XXL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/pants_male_XXL/front.jpg) | [.blend](../artifacts/garment-quality/sources/pants_male_XXL.blend) |
| Polo | female | XS | Pass | [Inspected](../artifacts/garment-quality/contacts/polo_female_XS.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/polo_female_XS/front.jpg) | [.blend](../artifacts/garment-quality/sources/polo_female_XS.blend) |
| Polo | female | S | Pass | [Inspected](../artifacts/garment-quality/contacts/polo_female_S.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/polo_female_S/front.jpg) | [.blend](../artifacts/garment-quality/sources/polo_female_S.blend) |
| Polo | female | M | Pass | [Inspected](../artifacts/garment-quality/contacts/polo_female_M.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/polo_female_M/front.jpg) | [.blend](../artifacts/garment-quality/sources/polo_female_M.blend) |
| Polo | female | L | Pass | [Inspected](../artifacts/garment-quality/contacts/polo_female_L.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/polo_female_L/front.jpg) | [.blend](../artifacts/garment-quality/sources/polo_female_L.blend) |
| Polo | female | XL | Pass | [Inspected](../artifacts/garment-quality/contacts/polo_female_XL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/polo_female_XL/front.jpg) | [.blend](../artifacts/garment-quality/sources/polo_female_XL.blend) |
| Polo | female | XXL | Pass | [Inspected](../artifacts/garment-quality/contacts/polo_female_XXL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/polo_female_XXL/front.jpg) | [.blend](../artifacts/garment-quality/sources/polo_female_XXL.blend) |
| Polo | male | XS | Pass | [Inspected](../artifacts/garment-quality/contacts/polo_male_XS.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/polo_male_XS/front.jpg) | [.blend](../artifacts/garment-quality/sources/polo_male_XS.blend) |
| Polo | male | S | Pass | [Inspected](../artifacts/garment-quality/contacts/polo_male_S.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/polo_male_S/front.jpg) | [.blend](../artifacts/garment-quality/sources/polo_male_S.blend) |
| Polo | male | M | Pass | [Inspected](../artifacts/garment-quality/contacts/polo_male_M.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/polo_male_M/front.jpg) | [.blend](../artifacts/garment-quality/sources/polo_male_M.blend) |
| Polo | male | L | Pass | [Inspected](../artifacts/garment-quality/contacts/polo_male_L.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/polo_male_L/front.jpg) | [.blend](../artifacts/garment-quality/sources/polo_male_L.blend) |
| Polo | male | XL | Pass | [Inspected](../artifacts/garment-quality/contacts/polo_male_XL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/polo_male_XL/front.jpg) | [.blend](../artifacts/garment-quality/sources/polo_male_XL.blend) |
| Polo | male | XXL | Pass | [Inspected](../artifacts/garment-quality/contacts/polo_male_XXL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/polo_male_XXL/front.jpg) | [.blend](../artifacts/garment-quality/sources/polo_male_XXL.blend) |
| T-Shirt | female | XS | Pass | [Inspected](../artifacts/garment-quality/contacts/t-shirt_female_XS.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/t-shirt_female_XS/front.jpg) | [.blend](../artifacts/garment-quality/sources/t-shirt_female_XS.blend) |
| T-Shirt | female | S | Pass | [Inspected](../artifacts/garment-quality/contacts/t-shirt_female_S.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/t-shirt_female_S/front.jpg) | [.blend](../artifacts/garment-quality/sources/t-shirt_female_S.blend) |
| T-Shirt | female | M | Pass | [Inspected](../artifacts/garment-quality/contacts/t-shirt_female_M.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/t-shirt_female_M/front.jpg) | [.blend](../artifacts/garment-quality/sources/t-shirt_female_M.blend) |
| T-Shirt | female | L | Pass | [Inspected](../artifacts/garment-quality/contacts/t-shirt_female_L.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/t-shirt_female_L/front.jpg) | [.blend](../artifacts/garment-quality/sources/t-shirt_female_L.blend) |
| T-Shirt | female | XL | Pass | [Inspected](../artifacts/garment-quality/contacts/t-shirt_female_XL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/t-shirt_female_XL/front.jpg) | [.blend](../artifacts/garment-quality/sources/t-shirt_female_XL.blend) |
| T-Shirt | female | XXL | Pass | [Inspected](../artifacts/garment-quality/contacts/t-shirt_female_XXL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/t-shirt_female_XXL/front.jpg) | [.blend](../artifacts/garment-quality/sources/t-shirt_female_XXL.blend) |
| T-Shirt | male | XS | Pass | [Inspected](../artifacts/garment-quality/contacts/t-shirt_male_XS.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/t-shirt_male_XS/front.jpg) | [.blend](../artifacts/garment-quality/sources/t-shirt_male_XS.blend) |
| T-Shirt | male | S | Pass | [Inspected](../artifacts/garment-quality/contacts/t-shirt_male_S.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/t-shirt_male_S/front.jpg) | [.blend](../artifacts/garment-quality/sources/t-shirt_male_S.blend) |
| T-Shirt | male | M | Pass | [Inspected](../artifacts/garment-quality/contacts/t-shirt_male_M.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/t-shirt_male_M/front.jpg) | [.blend](../artifacts/garment-quality/sources/t-shirt_male_M.blend) |
| T-Shirt | male | L | Pass | [Inspected](../artifacts/garment-quality/contacts/t-shirt_male_L.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/t-shirt_male_L/front.jpg) | [.blend](../artifacts/garment-quality/sources/t-shirt_male_L.blend) |
| T-Shirt | male | XL | Pass | [Inspected](../artifacts/garment-quality/contacts/t-shirt_male_XL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/t-shirt_male_XL/front.jpg) | [.blend](../artifacts/garment-quality/sources/t-shirt_male_XL.blend) |
| T-Shirt | male | XXL | Pass | [Inspected](../artifacts/garment-quality/contacts/t-shirt_male_XXL.jpg) | 45/45 | [3 views](../artifacts/garment-quality/before-replay/t-shirt_male_XXL/front.jpg) | [.blend](../artifacts/garment-quality/sources/t-shirt_male_XXL.blend) |
