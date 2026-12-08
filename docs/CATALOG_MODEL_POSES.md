# Catalog model poses

Administrators and owners can open **Design management → Saved designs → Catalog pose**, inspect either fit and choose **Original A-pose**, **Relaxed arms**, or **Staggered stance**, then save. Each design has its own choice. Both customer and guest 3D catalog cards use it. Catalog 3D cards now frame the complete mannequin. Detail previews start with that pose; viewer changes remain local to the preview. Studio previews also offer the Pose selector.

2D cutouts always use neutral geometry. UV coordinates, original model files, texture composition, exports, saved Studio documents and historical order snapshots are unchanged. Uploaded custom GLBs retain their supplied pose; this feature articulates the existing built-in models only.

The built-in assets are unrigged, baked meshes. `lib/model-pose.ts` applies a modest preview articulation using their measured shoulder and hip landmarks, cloning geometry and moving body/clothing through the same continuous field. Relaxed lowers the arms; staggered adds asymmetric arms, a small torso twist and opposing leg depth offsets. This is a presentation deformation, not a new cloth simulation or an animation rig. New geometries are disposed when the instance changes or unmounts. Cached assets remain intact. Catalog capture keys include the pose.

## Database rollout

Apply `supabase/migrations/20261212_catalog_model_poses.sql` after earlier migrations on hosted Supabase. It adds `designs.catalog_pose` with a neutral default, a constrained set of values, a dedicated `design.pose` operation in the existing audited mutation RPC, and the same public catalog field. Saving checks admin/owner membership and MFA in PostgreSQL. Direct write restrictions and existing RLS remain in place. The separate local database has this migration applied with an automatic backup; hosted execution is outstanding.

## Verification

- `node --import tsx --test tests/model-poses.test.ts tests/guest-access.test.ts`: geometry ownership/UV preservation, role restrictions, invalid values, public projection and guest regressions.
- `node scripts/check-catalog-pose-database.mjs`: real local PostgreSQL role/MFA checks, invalid pose rejection, persistence and public projection; all fixtures rolled back.
- `node --import tsx scripts/check-model-poses.mjs`: 186 garment assets × two additional poses, male/female XS–XXL where supported, including 13 female dress styles. Checks finite positions/normals, unchanged UVs and unchanged cached geometry. Geometry-only check; it does not prove absence of every possible cloth intersection.
- `tests/catalog-poses.spec.ts`: actual WebGL previews, administrator save/reopen, catalog capture, 2D reset, viewer selection, mobile outfits.
- Existing `tests/catalog-previews.spec.ts`: desktop/mobile catalog and detail behavior, published artwork and shared capture reuse.

Visual evidence and generated coverage matrix: `artifacts/model-poses/` (`coverage.csv`, `coverage.json`, male/female pose screenshots, catalog card and mobile previews). Existing catalog regression screenshots remain in `artifacts/catalog-previews/`.

Final results: 102 unit/static/database-suite tests passed, two pose browser workflows passed, four existing catalog browser regressions passed, and all 372 asset/pose checks passed. ESLint and production build passed. The dedicated local PostgreSQL role/MFA checks passed with fixtures rolled back. Local migration status: 19 tracked steps, zero pending.

Limitations: conservative preset poses only; no arbitrary joint editing, walking animation, cloth re-simulation or posing of imported GLBs. The mobile sleeveless/shorts visual case shows bunching at the upper/lower waist overlap from the preview fitting; this is not a production cloth simulation. Measurements and fit remain provisional as before. Hosted multi-account behavior requires the new migration before deployment.
