# Salapang 3D asset generation

The generator creates actual display mannequins and reusable garment GLBs from Blender primitives. It is deliberately reproducible and keeps editable Blender source output alongside the exported assets.

Run from the repository root with Blender 4.5 LTS:

```powershell
& 'C:\Users\Earl\Tools\Blender-4.5.10\blender-4.5.10-windows-x64\blender.exe' --background --factory-startup --python scripts/blender/generate_salapang_assets.py -- public/assets/3d
```

The output includes a manifest, editable `.blend` source, 12 mannequin GLBs, and 84 garment/fit GLBs. These are display-preview assets, not production sewing patterns; shop measurement validation remains required.
