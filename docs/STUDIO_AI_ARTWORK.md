# Studio AI artwork and keyboard deletion

AI Design is now a main toolbar tool, accessible from every design mode on
desktop and phone. Staff, administrators and owners retain their existing AI
generation permission. Customers can continue uploading and editing artwork.

The default output is a repeating fabric pattern. Artwork for one part is also
available, with a part selector. A prompt, optional palette, Generate button,
result preview, 2×2 repeat preview, explicit Apply and Discard controls replace
the old generator hidden under Mode B's advanced settings. Advanced tools link
back to AI Design.

Generation does not modify the document. Applying a pattern uses the existing
Mode C compositor across the clothing's applicable panels, with adjustable repeat
size and rotation in Design. Applying one-part artwork uses Mode B. Replacing
existing base artwork requires the existing confirmation flow. Originals and
logo/text overlays are kept, and applying is undoable. Source and layer limits,
read-only restrictions, existing authenticated API checks and ownership remain.

Print prompts now lead with the user's requested motifs and explicitly request
full-bleed flat artwork. Product category, design name, sewing/UV vocabulary and
garment-reference instructions are excluded from print prompts. Garment-reference
generation in the existing custom-design workflow remains unchanged. FLUX uses
its supported `steps` parameter; constraints are included in the prompt because
its API does not expose the legacy separate negative-prompt parameter.

Backspace and Delete remove a selected, unlocked artwork layer. Text inputs,
textareas, selects, editable content, open dialogs, tutorials, busy operations
and read-only designs are protected. Undo restores deleted layers.

## Verification

One real Cloudflare request used the exact description **“Floral pattern with
red and yellow accents”**, while Pants was selected. It returned a 1024×1024
flat floral image, visually inspected with no pants or product silhouette in the
source artwork. Its preview left the saved design unchanged. Applying tiled it
onto the pants mesh, preserved an existing text overlay and saved successfully.

- [Generated flat floral artwork](../artifacts/studio-ai/floral-flat.jpg)
- [Actual pattern applied to pants](../artifacts/studio-ai/floral-on-pants.png)
- [Live UI request result](../artifacts/studio-ai-live.log)
- [Prompt actually sent](../artifacts/studio-ai/floral-prompt.txt)
- [Desktop/phone and keyboard checks](../artifacts/studio-ai-tests.log)
- [Existing UI, tutorial and Mode B regression](../artifacts/studio-ai-regression.log)
- [Base-replacement confirmation and Save/continue check](../artifacts/studio-ai-replacement.log)
- [Prompt/decoder unit checks](../artifacts/studio-ai-unit.log)
- [TypeScript](../artifacts/studio-ai-types.log) / [ESLint](../artifacts/studio-ai-lint.log)

AI results are nondeterministic. Flat artwork and matching repeat edges are
requested, not guaranteed. The preview lets users reject unwanted objects or
inspect joins before applying. Browser checks use Chrome/software WebGL and
mobile viewport emulation. Existing saved artwork is not regenerated or changed.

Results: **10 targeted browser checks** and **5 prompt/response unit checks passed**.
The exact floral prompt was also exercised against the real Cloudflare API from
the Studio UI. See the [production build log](../artifacts/studio-ai-build.log).
