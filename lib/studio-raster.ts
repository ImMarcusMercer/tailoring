import sharp from "sharp";
export async function normalizeStudioRaster(data: Buffer) {
    if (data.length > 8388608)
        throw new Error("Image exceeds 8 MB.");
    const png = data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), jpeg = data[0] === 255 && data[1] === 216 && data[2] === 255, webp = data.toString("ascii", 0, 4) === "RIFF" && data.toString("ascii", 8, 12) === "WEBP";
    if (!png && !jpeg && !webp)
        throw new Error("Only PNG, JPEG and WebP are accepted. SVG is rejected.");
    const image = sharp(data, { limitInputPixels: 16777216, animated: false });
    const meta = await image.metadata();
    if (!meta.width || !meta.height || meta.width > 4096 || meta.height > 4096 || (meta.pages || 1) > 1)
        throw new Error("Image dimensions exceed 4096 × 4096, or image is animated.");
    const normalized = await image.rotate().toColorspace("srgb").png().toBuffer({ resolveWithObject: true });
    if (normalized.data.length > 8388608)
        throw new Error("Normalized image exceeds 8 MB.");
    return normalized;
}
