# Dress collection: baseline inspection

Inspected before changing assets, 4 December 2026.

The shipped `Dress` is one sleeveless front/back block from `quality_garments.py`, with a narrow neckline binding and modest hem flare. It has twelve sex/size assets in the historical v2 directory, but no style, sleeve or length metadata. The construction omits sleeves, collars, plackets, darts and waist seams. It is a reference, not the finished new collection.

The supplied female mannequin has six provisionally graded regional circumference/shoulder fits. The existing chart is a preview default pending shop approval. The source mannequin, grading function and all historical v2 URLs must remain unchanged.

The studio registry currently contains nine families and 108 fits. Its 2048-square atlas allocates front/back, sleeves, collar, cuffs and waistband. Actual UV triangles supply fitted editor outlines. Modes A/B/C, artwork, text, logo transforms, cropping, background removal, export, worker rendering and draft revisions already work and should be reused.

`StudioDocument` currently stores category, sex and size, with no dress style. The editor offers category/fit/size; `Garment3D` resolves one family asset. Catalog previews and order snapshots also have no style discriminator. Published snapshots pin baked per-fit atlases. The database enforces approved revision, owner/admin MFA, owned assets and twelve fitted atlas outputs. New female-only styles need an explicit, validated six-fit path; historical twelve-fit publications must keep working.

Integration will add optional style metadata without changing existing records. Documents and snapshots with no style continue resolving the historical dress. New styles use a separate asset directory and female-only compatibility. No existing model, template, saved design, role policy or historical order is replaced or reset.
