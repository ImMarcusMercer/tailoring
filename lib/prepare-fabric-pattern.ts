/** Prepare generated drafts for the editor's existing 750 KB upload limit.
 * Customer uploads and original AI source images are not overwritten.
 */
export async function prepareFabricPattern(source: string, maximumBytes = 750 * 1024) {
  const image = new window.Image();
  image.decoding = "async";
  image.src = source;
  await image.decode();
  const encodedBytes = (value: string) => Math.ceil((value.length - value.indexOf(",") - 1) * .75);
  if (encodedBytes(source) <= maximumBytes && Math.max(image.naturalWidth, image.naturalHeight) <= 1536) return source;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("The browser could not prepare this fabric pattern.");
  try {
    for (const maximumSide of [1536, 1024, 768, 512]) {
      const scale = Math.min(1, maximumSide / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.imageSmoothingQuality = "high";
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of [.86, .74, .62, .50]) {
        const prepared = canvas.toDataURL("image/webp", quality);
        if (encodedBytes(prepared) <= maximumBytes) return prepared;
      }
    }
    throw new Error("The generated pattern is too large for the editor. Download the original and prepare a smaller image.");
  } finally {
    canvas.width = canvas.height = 0;
  }
}
