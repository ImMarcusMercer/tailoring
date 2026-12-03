/** Sewing-panel atlas. Authoring uses Blender's bottom-left UV origin.
 * glTF flips the UV V coordinate on export; canvas images stay top-left.
 */
import atlasLayout from "./garment-atlas-layout.json";
export type ArtworkPlacement = "pattern" | "graphic" | "reference";
export type PanelRect = readonly [number, number, number, number];
export const garmentAtlasRegions: Record<string, PanelRect> = Object.fromEntries(
  Object.entries(atlasLayout).map(([name, rect]) => [name, [rect[0], rect[1], rect[2], rect[3]] as const]),
);

type Source = CanvasImageSource & { width: number; height: number };
const N = 2048;

export function atlasCanvasRect([u, v, w, h]: PanelRect, resolution = N) {
  return [u * resolution, (1 - v - h) * resolution, w * resolution, h * resolution] as const;
}

export function createGarmentAtlas(front: Source | undefined, back: Source | undefined, placement: ArtworkPlacement, color = "#93acbd") {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = N;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas artwork processing is unavailable.");
  context.fillStyle = color;
  context.fillRect(0, 0, N, N);
  if (placement === "reference") return canvas;
  for (const [name, region] of Object.entries(garmentAtlasRegions)) {
    const source = name === "back" ? back || front : front || back;
    if (!source || !source.width || !source.height) continue;
    const [x, y, w, h] = atlasCanvasRect(region);
    context.save();
    context.beginPath();context.rect(x, y, w, h);context.clip();
    if (placement === "pattern") {
      // Equal texel density across panels; thin trims never stretch an image.
      const tileW = 512, tileH = Math.max(32, Math.min(4096, tileW * source.height / source.width));
      for (let xx = x; xx < x + w; xx += tileW) {
        for (let yy = y; yy < y + h; yy += tileH) context.drawImage(source, xx, yy, tileW, tileH);
      }
    } else if ((name === "front" && front) || (name === "back" && back)) {
      // Logos and lettering are composited into the fabric UV, with their
      // aspect ratio intact. No image plane or projector geometry is added.
      const width = w * .43, height = h * .29;
      const scale = Math.min(width / source.width, height / source.height);
      const dw = source.width * scale, dh = source.height * scale;
      context.drawImage(source, x + (w - dw) / 2, y + h * .22 + (height - dh) / 2, dw, dh);
    }
    context.restore();
  }
  return canvas;
}
