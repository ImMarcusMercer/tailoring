# Salapang 3D asset implementation

The repository now contains a reproducible Blender-generated display library under `public/assets/3d`:

- 12 neutral mannequin GLBs: male and female profiles for XS, S, M, L, XL, and XXL.
- 84 garment GLBs: Dress Shirt, Polo, T-Shirt, Jersey, Blazer, Pants, and Dress for both profiles and all six sizes.
- `manifest.json` describing coverage and UV template version.
- `sources/salapang_garment_library.blend` containing an editable representative Blender scene.
- Six representative Eevee renders under `renders/` (front, back, and three-quarter views for male/female M jerseys).

Every garment export has UVs and named print panels (`Print_Front`, `Print_Back`, or `Print_Left_Leg`) with dedicated materials. The web renderer uses an uploaded model first and otherwise selects the generated template by category and size; artwork is mapped to those print panels. Legacy uploaded models and existing database records remain supported.

Generate and validate from the repository root:

```powershell
& 'C:\Users\Earl\Tools\Blender-4.5.10\blender-4.5.10-windows-x64\blender.exe' --background --factory-startup --python scripts/blender/generate_salapang_assets.py -- public/assets/3d
& 'C:\Users\Earl\Tools\Blender-4.5.10\blender-4.5.10-windows-x64\blender.exe' --background --factory-startup --python scripts/blender/validate_salapang_assets.py -- public/assets/3d
& 'C:\Users\Earl\Tools\Blender-4.5.10\blender-4.5.10-windows-x64\blender.exe' --background --factory-startup --python scripts/blender/render_salapang_previews.py -- public/assets/3d
```

These are presentation/fit-preview assets, not manufacturing sewing patterns. The repository did not contain authoritative body measurement charts, so a tailor must validate measurements, ease, seam allowances, and production patterns before using them for cutting.

MCP for Blender was installed and registered with Codex using the third-party `mcp-for-blender` server. Its Blender add-on must be enabled in the Blender UI and its socket server started before live MCP tools can connect; the headless generation and validation scripts are the verified fallback for CI and this workspace.
