import { initialCrop, type CropState } from "./studio-document";
export async function studioImageBlob(url: string) { if (!url.startsWith('data:')) {
    const response = await fetch(url);
    if (!response.ok)
        throw new Error('Source image is unavailable.');
    return response.blob();
} const match = /^data:(image\/(?:png|jpeg|webp));base64,([a-z0-9+/=]+)$/i.exec(url); if (!match || match[2].length > 12 * 1024 * 1024)
    throw new Error('Invalid or oversized raster source.'); const bytes = Uint8Array.from(atob(match[2]), c => c.charCodeAt(0)); return new Blob([bytes], { type: match[1] }); }
export async function loadStudioImage(url: string) { const image = new Image(); image.crossOrigin = "anonymous"; image.src = url; await image.decode(); return image; }
export async function readStudioFile(file: File) {
    if (file.size > 8 * 1024 * 1024)
        throw new Error("Choose PNG, JPG or WebP under 8 MB.");
    const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    const png = bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71;
    const jpg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
    const webp = String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
    if (!png && !jpg && !webp)
        throw new Error("Only decoded PNG, JPEG and WebP are supported. SVG is not accepted.");
    const url = URL.createObjectURL(file);
    try {
        const image = await loadStudioImage(url);
        if (image.width > 4096 || image.height > 4096 || image.width * image.height > 16777216)
            throw new Error("Maximum image dimensions are 4096 × 4096.");
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        canvas.getContext("2d")!.drawImage(image, 0, 0);
        const normalized={ url: canvas.toDataURL("image/png"), width: image.width, height: image.height };
        canvas.width=canvas.height=0;
        return normalized;
    }
    finally {
        URL.revokeObjectURL(url);
    }
}
export function edgeConnectedMask(data: Uint8ClampedArray, width: number, height: number, color: [
    number,
    number,
    number
], tolerance: number) {
    const mask = new Uint8Array(width * height);
    mask.fill(255);
    const seen = new Uint8Array(width * height);
    const queue = new Uint32Array(width * height);
    let head = 0, tail = 0;
    const visit = (i: number) => { if (seen[i])
        return; seen[i] = 1; const k = i * 4; const delta = Math.sqrt((data[k] - color[0]) ** 2 + (data[k + 1] - color[1]) ** 2 + (data[k + 2] - color[2]) ** 2); if (delta <= tolerance) {
        mask[i] = 0;
        queue[tail++] = i;
    } };
    for (let x = 0; x < width; x++) {
        visit(x);
        visit((height - 1) * width + x);
    }
    for (let y = 0; y < height; y++) {
        visit(y * width);
        visit(y * width + width - 1);
    }
    while (head < tail) {
        const i = queue[head++], x = i % width, y = Math.floor(i / width);
        if (x > 0)
            visit(i - 1);
        if (x + 1 < width)
            visit(i + 1);
        if (y > 0)
            visit(i - width);
        if (y + 1 < height)
            visit(i + width);
    }
    return mask;
}
export async function processStudioCrop(url: string, crop: CropState = initialCrop) {
    const source = await loadStudioImage(url), working = document.createElement("canvas");
    working.width = source.width;
    working.height = source.height;
    const ctx = working.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(source, 0, 0);
    const brushWork = crop.strokes.reduce((sum, s) => sum + s.points.length * Math.PI * (s.radius * Math.min(source.width, source.height)) ** 2, 0);
    if (brushWork > 80000000)
        throw new Error("This mask is too complex for one local edit. Apply fewer brush strokes or use a smaller source image.");
    if (crop.background || crop.strokes.length) {
        const pixels = ctx.getImageData(0, 0, working.width, working.height), original = pixels.data.slice();
        let mask: Uint8Array<ArrayBufferLike> = new Uint8Array(working.width * working.height);
        mask.fill(255);
        if (crop.background) {
            const c = crop.background;
            mask = edgeConnectedMask(original, working.width, working.height, [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)], crop.tolerance);
        }
        for (const stroke of crop.strokes)
            for (const [u, v] of stroke.points) {
                const x = Math.round(u * working.width), y = Math.round(v * working.height), radius = Math.max(1, stroke.radius * Math.min(working.width, working.height));
                for (let yy = Math.max(0, Math.floor(y - radius)); yy < Math.min(working.height, y + radius); yy++)
                    for (let xx = Math.max(0, Math.floor(x - radius)); xx < Math.min(working.width, x + radius); xx++)
                        if ((xx - x) ** 2 + (yy - y) ** 2 <= radius ** 2)
                            mask[yy * working.width + xx] = stroke.restore ? 255 : 0;
            }
        for (let i = 0; i < mask.length; i++)
            pixels.data[i * 4 + 3] = Math.round(original[i * 4 + 3] * mask[i] / 255);
        ctx.putImageData(pixels, 0, 0);
    }
    const x = crop.x * source.width, y = crop.y * source.height, w = crop.width * source.width, h = (crop.shape === "rectangle" ? crop.height * source.height : w);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(w));
    canvas.height = Math.max(1, Math.floor(Math.min(h, source.height - y)));
    if (crop.shape !== "rectangle")
        canvas.width = canvas.height = Math.min(canvas.width, canvas.height);
    const out = canvas.getContext("2d")!;
    out.save();
    if (crop.shape === "circle") {
        out.beginPath();
        out.ellipse(canvas.width / 2, canvas.height / 2, canvas.width / 2, canvas.height / 2, 0, 0, Math.PI * 2);
        out.clip();
    }
    out.translate(canvas.width / 2, canvas.height / 2);
    out.rotate(crop.rotation * Math.PI / 180);
    out.scale(crop.zoom, crop.zoom);
    out.translate(-canvas.width / 2 + crop.panX * w, -canvas.height / 2 + crop.panY * h);
    out.drawImage(working, -x, -y);
    out.restore();
    working.width = working.height = 0;
    const pixels = out.getImageData(0, 0, canvas.width, canvas.height);
    let alpha = false;
    for (let i = 3; i < pixels.data.length; i += 4)
        if (pixels.data[i] < 255) {
            alpha = true;
            break;
        }
    return { url: canvas.toDataURL("image/png"), width: canvas.width, height: canvas.height, alpha };
}
export async function sampledAtlasCoverage(url: string, maskUrl: string) { const [image, mask] = await Promise.all([loadStudioImage(url), loadStudioImage(maskUrl)]); const a = document.createElement('canvas'), b = document.createElement('canvas'); a.width = a.height = b.width = b.height = 128; const ac = a.getContext('2d', { willReadFrequently: true })!, bc = b.getContext('2d', { willReadFrequently: true })!; ac.drawImage(image, 0, 0, 128, 128); bc.drawImage(mask, 0, 0, 128, 128); const ap = ac.getImageData(0, 0, 128, 128).data, bp = bc.getImageData(0, 0, 128, 128).data; let total = 0, painted = 0; for (let i = 3; i < ap.length; i += 4)
    if (bp[i] > 128) {
        total++;
        if (ap[i] > 240)
            painted++;
    } return total ? painted / total : 0; }
export function effectivePpi(width: number, height: number, widthCm: number, heightCm: number) { return Math.min(width / (widthCm / 2.54), height / (heightCm / 2.54)); }
